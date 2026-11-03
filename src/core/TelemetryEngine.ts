// src/core/TelemetryEngine.ts
//
// Layer 2: Deterministic Behavioral Telemetry.
// Pure TypeScript. MUST NOT import pixi.js or gsap.
// Captures user decisions at the exact millisecond of physical input —
// BEFORE any spring animations, camera pans, or character walks execute.
import type { ScoringConfig } from '../schemas/WorldSchema';
import { DEFAULT_WORLD1_SCORING } from '../config/worldConfig.schema';

export type PathInspectionBehavior = 'INSPECTED_NONE' | 'INSPECTED_ONE' | 'INSPECTED_BOTH';

export { DEFAULT_WORLD1_SCORING };

export interface StageTelemetry {
  stageId: string;
  taskStartTimeMs: number;
  taskCompleteTimeMs: number;
  /** Excludes animation & camera pan durations */
  netDecisionDurationMs: number;
  invalidDropCount: number;
  hintsUsedTier: 0 | 1 | 2 | 3;
  inspectedPaths: Set<string>;
  selectedPathId: string | null;
  pathForkArrivalTimeMs: number;
  pathCommitTimeMs: number;
  /** First pickup timestamp per part id (additive; not used in scoring) */
  partPickupTimesMs: Record<string, number>;
}

export interface MedicalScoreOutput {
  totalScore: number;
  /** Derived from path inspection & invalid drops */
  impulsivityIndex: number;
  /** Derived from net completion time */
  processingSpeedScore: number;
  /** Derived from hint tiers triggered */
  scaffoldingDependency: number;
  recommendations: string[];
}

export class TelemetryEngine {
  private stages = new Map<string, StageTelemetry>();
  private pausedAnimationDurationMs = 0;
  private pauseStartMs: number | null = null;

  public startStage(stageId: string): void {
    this.pausedAnimationDurationMs = 0;
    this.pauseStartMs = null;
    this.stages.set(stageId, {
      stageId,
      taskStartTimeMs: performance.now(),
      taskCompleteTimeMs: 0,
      netDecisionDurationMs: 0,
      invalidDropCount: 0,
      hintsUsedTier: 0,
      inspectedPaths: new Set<string>(),
      selectedPathId: null,
      pathForkArrivalTimeMs: 0,
      pathCommitTimeMs: 0,
      partPickupTimesMs: {},
    });
  }

  /** Record the exact millisecond the kid first picks up a part (before any tween). */
  public recordPartPickup(stageId: string, partId: string): void {
    const data = this.stages.get(stageId);
    if (!data) return;
    if (data.partPickupTimesMs[partId] !== undefined) return;
    data.partPickupTimesMs[partId] = performance.now();
  }

  /** True while a non-interactive camera pan / walk is in progress. HintScheduler uses this. */
  public isTimerPaused(): boolean {
    return this.pauseStartMs !== null;
  }

  /** Call when non-interactive camera pans or transitions run so animations never penalize the kid */
  public pauseTimerForAnimation(): void {
    if (this.pauseStartMs === null) {
      this.pauseStartMs = performance.now();
    }
  }

  public resumeTimerAfterAnimation(): void {
    if (this.pauseStartMs !== null) {
      this.pausedAnimationDurationMs += performance.now() - this.pauseStartMs;
      this.pauseStartMs = null;
    }
  }

  public recordInvalidDrop(stageId: string): void {
    const data = this.stages.get(stageId);
    if (data) data.invalidDropCount += 1;
  }

  public recordHintTriggered(stageId: string, tier: 1 | 2 | 3): void {
    const data = this.stages.get(stageId);
    if (data && tier > data.hintsUsedTier) {
      data.hintsUsedTier = tier;
    }
  }

  /** Fired the exact millisecond the final part enters the magnetic socket (BEFORE spring animation) */
  public markTaskCompleted(stageId: string): void {
    const data = this.stages.get(stageId);
    if (!data) return;
    data.taskCompleteTimeMs = performance.now();
    data.netDecisionDurationMs =
      data.taskCompleteTimeMs - data.taskStartTimeMs - this.pausedAnimationDurationMs;
  }

  public markPathForkReached(stageId: string): void {
    const data = this.stages.get(stageId);
    if (data) data.pathForkArrivalTimeMs = performance.now();
  }

  public recordPathPreview(stageId: string, pathId: string): void {
    const data = this.stages.get(stageId);
    if (data) data.inspectedPaths.add(pathId);
  }

  public recordPathCommitted(stageId: string, pathId: string): void {
    const data = this.stages.get(stageId);
    if (!data) return;
    data.selectedPathId = pathId;
    data.pathCommitTimeMs = performance.now();
  }

  public getStage(stageId: string): StageTelemetry | undefined {
    return this.stages.get(stageId);
  }

  /** Pure, deterministic scoring function — identical inputs always yield identical outputs */
  public evaluateWorld1(
    stageId: string,
    totalAvailablePaths = 2,
    scoring: ScoringConfig = DEFAULT_WORLD1_SCORING
  ): MedicalScoreOutput {
    const data = this.stages.get(stageId);
    if (!data) throw new Error(`Missing telemetry for stage: ${stageId}`);

    const inspectionCount = data.inspectedPaths.size;
    const inspectionBehavior: PathInspectionBehavior =
      inspectionCount === 0
        ? 'INSPECTED_NONE'
        : inspectionCount < totalAvailablePaths
          ? 'INSPECTED_ONE'
          : 'INSPECTED_BOTH';

    // 1. Exploratory / Impulsivity Score (0 - 100)
    const explorationBase =
      inspectionBehavior === 'INSPECTED_BOTH'
        ? scoring.exploration.both
        : inspectionBehavior === 'INSPECTED_ONE'
          ? scoring.exploration.one
          : scoring.exploration.none;
    const impulsivityPenalty = Math.min(
      scoring.invalidDropPenaltyMax,
      data.invalidDropCount * scoring.invalidDropPenaltyPer
    );
    const impulsivityIndex = Math.max(0, explorationBase - impulsivityPenalty);

    // 2. Processing Speed Score
    const seconds = data.netDecisionDurationMs / 1000;
    const processingSpeedScore = Math.max(
      scoring.speed.floor,
      Math.min(
        100,
        Math.round(
          100 - Math.max(0, seconds - scoring.speed.targetSeconds) * scoring.speed.penaltyPerSecond
        )
      )
    );

    // 3. Scaffolding Dependency (Hints used)
    const scaffoldingDependency = 100 - scoring.hintPenalties[data.hintsUsedTier];

    const totalScore = Math.round(
      impulsivityIndex * scoring.weights.impulsivity +
        processingSpeedScore * scoring.weights.processingSpeed +
        scaffoldingDependency * scoring.weights.scaffolding
    );

    const recommendations: string[] = [];
    if (inspectionBehavior === 'INSPECTED_NONE') {
      recommendations.push(scoring.recommendations.inspectNone);
    }
    if (data.invalidDropCount > scoring.recommendations.invalidDrops.threshold) {
      recommendations.push(scoring.recommendations.invalidDrops.text);
    }
    if (data.hintsUsedTier >= scoring.recommendations.hintTier.minTier) {
      recommendations.push(scoring.recommendations.hintTier.text);
    }

    return {
      totalScore,
      impulsivityIndex,
      processingSpeedScore,
      scaffoldingDependency,
      recommendations,
    };
  }
}
