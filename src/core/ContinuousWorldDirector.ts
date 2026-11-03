// src/core/ContinuousWorldDirector.ts
//
// Issue #2: Persistent character, camera lerp, Day→Night, parallax.
import { Container, ColorMatrixFilter } from 'pixi.js';
import gsap from 'gsap';
import { TelemetryEngine } from './TelemetryEngine';
import type { TransitionZoneConfig } from '../schemas/WorldSchema';
import { DESIGN_W } from '../presentation/assets';

interface ParallaxLayer {
  container: Container;
  factor: number;
}

export class ContinuousWorldDirector {
  private cameraX = 0;
  private targetCameraX = 0;
  private characterVelocityX = 0;
  private isPeekingPath = false;
  private ambientColorFilter = new ColorMatrixFilter();
  private parallaxLayers: ParallaxLayer[] = [];
  private onWalkStart?: () => void;
  private onWalkEnd?: () => void;
  /** Proxy so GSAP can tween the camera during peeks (soft lerp is too slow for far trails). */
  private camTween = { x: 0 };
  private peekReturnCall?: gsap.core.Tween;

  constructor(
    private stageId: string,
    private worldContainer: Container,
    private characterLayer: Container,
    private daySkyLayer: Container,
    private nightSkyLayer: Container,
    private characterRig: Container,
    private flashlightBeamCone: Container,
    private transitionZone: TransitionZoneConfig,
    private telemetry: TelemetryEngine,
    private onUpdateAudioCrossfade: (nightProgress: number) => void
  ) {
    void this.ambientColorFilter;
    this.nightSkyLayer.alpha = 0;
    this.flashlightBeamCone.alpha = 0;
  }

  public getAmbientFilter(): ColorMatrixFilter {
    return this.ambientColorFilter;
  }

  public getCharacterX(): number {
    return this.characterRig.x;
  }

  public registerParallaxLayer(container: Container, factor: number): void {
    this.parallaxLayers.push({ container, factor });
  }

  public setWalkHooks(onStart: () => void, onEnd: () => void): void {
    this.onWalkStart = onStart;
    this.onWalkEnd = onEnd;
  }

  public walkCharacterTo(
    destinationX: number,
    durationSec: number,
    onArrived?: () => void
  ): void {
    this.isPeekingPath = false;
    this.telemetry.pauseTimerForAnimation();
    this.onWalkStart?.();

    // Facing is handled by CharacterSprite.setFacing / setState — do NOT flip root.scale.x
    // (that would invert the carried flashlight and fight the wait pose).

    gsap.to(this.characterRig, {
      x: destinationX,
      duration: durationSec,
      ease: 'sine.inOut',
      onUpdate: () => {
        if (!this.isPeekingPath) {
          this.targetCameraX = Math.max(0, this.characterRig.x - 350);
        }
        this.updateEnvironmentByPosition(this.characterRig.x);
      },
      onComplete: () => {
        this.characterVelocityX = 0;
        this.telemetry.resumeTimerAfterAnimation();
        this.onWalkEnd?.();
        if (onArrived) onArrived();
      },
    });
  }

  public tick(deltaTime: number): void {
    const lerpFactor = 1 - Math.pow(0.001, deltaTime * 0.016);
    this.cameraX += (this.targetCameraX - this.cameraX) * lerpFactor;
    this.worldContainer.x = -this.cameraX;
    this.characterLayer.x = -this.cameraX;
    for (const layer of this.parallaxLayers) {
      layer.container.x = -this.cameraX * layer.factor;
    }
  }

  private updateEnvironmentByPosition(charX: number): void {
    const { startX, endX } = this.transitionZone;
    const rawProgress = (charX - startX) / (endX - startX);
    const p = Math.max(0, Math.min(1, rawProgress));

    this.daySkyLayer.alpha = 1 - p;
    this.nightSkyLayer.alpha = p;

    const r = 1 - p * 0.45;
    const g = 1 - p * 0.35;
    const b = 1 - p * 0.12;
    this.ambientColorFilter.matrix = [
      r, 0, 0, 0, 0,
      0, g, 0, 0, 0,
      0, 0, b, 0, 0,
      0, 0, 0, 1, 0,
    ];

    if (p > 0.5) {
      this.flashlightBeamCone.alpha = Math.min(1, (p - 0.5) * 2);
    } else {
      this.flashlightBeamCone.alpha = 0;
    }

    this.onUpdateAudioCrossfade(p);
  }

  /**
   * Pan the camera so `branchPreviewWorldX` is centered in the viewport.
   * Trails live past the fork viewport (and past each other) so Peek reveals
   * something the kid cannot already see from the signpost.
   */
  public previewPathBranch(pathId: string, branchPreviewWorldX: number): void {
    this.isPeekingPath = true;
    this.telemetry.recordPathPreview(this.stageId, pathId);

    const peekCam = Math.max(0, branchPreviewWorldX - DESIGN_W / 2);
    const homeCam = Math.max(0, this.characterRig.x - 350);

    gsap.killTweensOf(this.camTween);
    this.peekReturnCall?.kill();

    this.camTween.x = this.cameraX;
    gsap.to(this.camTween, {
      x: peekCam,
      duration: 1.05,
      ease: 'power2.inOut',
      onUpdate: () => {
        this.cameraX = this.camTween.x;
        this.targetCameraX = this.camTween.x;
      },
    });

    // Hold on the trail, then pan home.
    this.peekReturnCall = gsap.delayedCall(2.7, () => {
      gsap.to(this.camTween, {
        x: homeCam,
        duration: 1.05,
        ease: 'power2.inOut',
        onUpdate: () => {
          this.cameraX = this.camTween.x;
          this.targetCameraX = this.camTween.x;
        },
        onComplete: () => {
          this.isPeekingPath = false;
          this.targetCameraX = Math.max(0, this.characterRig.x - 350);
        },
      });
    });
  }

  public commitToPath(pathId: string, nightStageDestinationX: number, onArrived?: () => void): void {
    this.telemetry.recordPathCommitted(this.stageId, pathId);
    this.walkCharacterTo(nightStageDestinationX, 3.2, onArrived);
  }
}
