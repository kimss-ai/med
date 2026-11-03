// src/core/AudioDirector.ts
//
// Howler crossfade wrapper. Silent no-op when URLs are null (no assets yet).
import { Howl } from 'howler';
import type { AudioConfig } from '../schemas/WorldSchema';

export class AudioDirector {
  private day: Howl | null = null;
  private night: Howl | null = null;
  private started = false;

  constructor(config: AudioConfig) {
    if (config.dayAmbienceUrl) {
      this.day = new Howl({
        src: [config.dayAmbienceUrl],
        loop: true,
        volume: 1,
        preload: true,
      });
    }
    if (config.nightAmbienceUrl) {
      this.night = new Howl({
        src: [config.nightAmbienceUrl],
        loop: true,
        volume: 0,
        preload: true,
      });
    }
  }

  /** Start loops on first user gesture if audio assets exist. */
  public ensurePlaying(): void {
    if (this.started) return;
    this.started = true;
    this.day?.play();
    this.night?.play();
  }

  /** Pure function of night progress p in [0, 1]. */
  public setNightProgress(p: number): void {
    const clamped = Math.max(0, Math.min(1, p));
    this.day?.volume(1 - clamped);
    this.night?.volume(clamped);
  }

  public dispose(): void {
    this.day?.unload();
    this.night?.unload();
    this.day = null;
    this.night = null;
  }
}
