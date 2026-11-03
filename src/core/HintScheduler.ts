// src/core/HintScheduler.ts
//
// Pure behavior. MUST NOT import pixi.js or gsap.
// Accumulates active (non-paused) time and fires progressive hint tiers.
import type { HintTimersConfig } from '../schemas/WorldSchema';
import type { TelemetryEngine } from './TelemetryEngine';

export type HintTier = 1 | 2 | 3;

export class HintScheduler {
  private activeMs = 0;
  private stopped = false;
  private fired = new Set<HintTier>();

  constructor(
    private timers: HintTimersConfig,
    private telemetry: TelemetryEngine,
    private onHint: (tier: HintTier) => void
  ) {}

  /** Call from the Pixi ticker with delta milliseconds. */
  public tick(deltaMs: number): void {
    if (this.stopped) return;
    if (this.telemetry.isTimerPaused()) return;

    this.activeMs += deltaMs;
    this.maybeFire(1, this.timers.tier1 * 1000);
    this.maybeFire(2, this.timers.tier2 * 1000);
    this.maybeFire(3, this.timers.tier3 * 1000);
  }

  private maybeFire(tier: HintTier, thresholdMs: number): void {
    if (this.fired.has(tier)) return;
    if (this.activeMs < thresholdMs) return;
    this.fired.add(tier);
    this.onHint(tier);
  }

  public stop(): void {
    this.stopped = true;
  }
}
