import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TelemetryEngine, DEFAULT_WORLD1_SCORING } from './TelemetryEngine';
import type { ScoringConfig } from '../schemas/WorldSchema';

describe('TelemetryEngine', () => {
  let now = 0;
  let engine: TelemetryEngine;

  beforeEach(() => {
    now = 1_000;
    vi.stubGlobal('performance', {
      now: () => now,
    });
    engine = new TelemetryEngine();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('excludes paused animation time from netDecisionDurationMs', () => {
    engine.startStage('assemble_flashlight');
    now = 1_000 + 5_000; // 5s of active work
    engine.pauseTimerForAnimation();
    now = 1_000 + 5_000 + 3_000; // 3s walk
    engine.resumeTimerAfterAnimation();
    now = 1_000 + 5_000 + 3_000 + 2_000; // 2s more active
    engine.markTaskCompleted('assemble_flashlight');

    const stage = engine.getStage('assemble_flashlight')!;
    expect(stage.netDecisionDurationMs).toBe(7_000);
  });

  it('keeps hint tier monotonic (never decreases)', () => {
    engine.startStage('assemble_flashlight');
    engine.recordHintTriggered('assemble_flashlight', 2);
    engine.recordHintTriggered('assemble_flashlight', 1);
    expect(engine.getStage('assemble_flashlight')!.hintsUsedTier).toBe(2);
  });

  it('evaluateWorld1 is deterministic for identical inputs', () => {
    engine.startStage('assemble_flashlight');
    now = 1_000 + 12_000;
    engine.markTaskCompleted('assemble_flashlight');
    engine.recordPathPreview('assemble_flashlight', 'path_a');
    engine.recordPathPreview('assemble_flashlight', 'path_b');
    engine.recordPathCommitted('assemble_flashlight', 'path_a');
    engine.recordInvalidDrop('assemble_flashlight');
    engine.recordInvalidDrop('assemble_flashlight');
    engine.recordHintTriggered('assemble_flashlight', 1);

    const a = engine.evaluateWorld1('assemble_flashlight', 2);
    const b = engine.evaluateWorld1('assemble_flashlight', 2);
    expect(a).toEqual(b);
    expect(a.impulsivityIndex).toBe(100 - 16); // BOTH inspected, 2 invalid drops * 8
    expect(a.scaffoldingDependency).toBe(90);
    expect(a.processingSpeedScore).toBe(100); // under 15s target
    expect(a.totalScore).toBe(Math.round(84 * 0.4 + 100 * 0.35 + 90 * 0.25));
  });

  it('penalizes INSPECTED_NONE and recommends inspection', () => {
    engine.startStage('assemble_flashlight');
    now = 1_000 + 20_000;
    engine.markTaskCompleted('assemble_flashlight');
    engine.recordPathCommitted('assemble_flashlight', 'path_a');

    const score = engine.evaluateWorld1('assemble_flashlight', 2);
    expect(score.impulsivityIndex).toBe(25);
    expect(score.recommendations.some((r) => r.includes('preview both trails'))).toBe(true);
  });

  it('throws when evaluateWorld1 is called without stage data', () => {
    expect(() => engine.evaluateWorld1('missing')).toThrow(/Missing telemetry/);
  });

  it('isTimerPaused reflects pause/resume lifecycle', () => {
    engine.startStage('assemble_flashlight');
    expect(engine.isTimerPaused()).toBe(false);
    engine.pauseTimerForAnimation();
    expect(engine.isTimerPaused()).toBe(true);
    engine.resumeTimerAfterAnimation();
    expect(engine.isTimerPaused()).toBe(false);
  });

  it('records first part pickup only and does not affect scoring', () => {
    engine.startStage('assemble_flashlight');
    now = 1_500;
    engine.recordPartPickup('assemble_flashlight', 'part_battery');
    now = 1_800;
    engine.recordPartPickup('assemble_flashlight', 'part_battery'); // ignored
    now = 2_000;
    engine.recordPartPickup('assemble_flashlight', 'part_bulb');

    const stage = engine.getStage('assemble_flashlight')!;
    expect(stage.partPickupTimesMs.part_battery).toBe(1_500);
    expect(stage.partPickupTimesMs.part_bulb).toBe(2_000);

    now = 1_000 + 12_000;
    engine.markTaskCompleted('assemble_flashlight');
    engine.recordPathPreview('assemble_flashlight', 'path_a');
    engine.recordPathPreview('assemble_flashlight', 'path_b');
    const score = engine.evaluateWorld1('assemble_flashlight', 2);
    expect(score.impulsivityIndex).toBe(100);
    expect(score.processingSpeedScore).toBe(100);
  });

  it('evaluateWorld1 with DEFAULT_WORLD1_SCORING matches default call', () => {
    engine.startStage('assemble_flashlight');
    now = 1_000 + 12_000;
    engine.markTaskCompleted('assemble_flashlight');
    engine.recordPathPreview('assemble_flashlight', 'path_a');
    engine.recordPathPreview('assemble_flashlight', 'path_b');
    engine.recordInvalidDrop('assemble_flashlight');
    engine.recordHintTriggered('assemble_flashlight', 1);

    const a = engine.evaluateWorld1('assemble_flashlight', 2);
    const b = engine.evaluateWorld1('assemble_flashlight', 2, DEFAULT_WORLD1_SCORING);
    expect(a).toEqual(b);
  });

  it('evaluateWorld1 respects custom ScoringConfig deterministically', () => {
    const custom: ScoringConfig = {
      ...DEFAULT_WORLD1_SCORING,
      weights: { impulsivity: 1, processingSpeed: 0, scaffolding: 0 },
      exploration: { both: 50, one: 25, none: 0 },
      invalidDropPenaltyPer: 0,
      invalidDropPenaltyMax: 0,
      recommendations: {
        inspectNone: 'CUSTOM_INSPECT',
        invalidDrops: { threshold: 99, text: 'CUSTOM_DROPS' },
        hintTier: { minTier: 3, text: 'CUSTOM_HINT' },
      },
    };

    engine.startStage('assemble_flashlight');
    now = 1_000 + 12_000;
    engine.markTaskCompleted('assemble_flashlight');
    // no path previews → INSPECTED_NONE
    engine.recordPathCommitted('assemble_flashlight', 'path_a');

    const a = engine.evaluateWorld1('assemble_flashlight', 2, custom);
    const b = engine.evaluateWorld1('assemble_flashlight', 2, custom);
    expect(a).toEqual(b);
    expect(a.impulsivityIndex).toBe(0);
    expect(a.totalScore).toBe(0);
    expect(a.recommendations).toEqual(['CUSTOM_INSPECT']);
  });
});
