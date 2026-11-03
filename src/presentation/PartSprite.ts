// src/presentation/PartSprite.ts
//
// Flashlight part sprite: kit-cut texture (exact hitArea) or legacy strip + tilt.
import { Circle, Container, Sprite, Texture, type ContainerChild } from 'pixi.js';

export type PartHitArea = NonNullable<ContainerChild['hitArea']>;

export interface PartSpriteOpts {
  /** Visual size while scattered in the world (px). Default 72. */
  displaySize?: number;
  /** Exact hit shape in sprite-local space (kit cuts). */
  hitArea?: PartHitArea;
  /**
   * When set, the inner sprite is drawn at this scale (matches shell),
   * and root.scale is used for world pickup size → 1 on lock.
   */
  lockScale?: number;
}

export class PartSprite {
  public readonly root = new Container();
  private sprite: Sprite;
  private frames: Texture[];
  private lastX = 0;
  public readonly lockScale: number;

  constructor(frames: Texture[], opts: number | PartSpriteOpts = 72) {
    const options: PartSpriteOpts =
      typeof opts === 'number' ? { displaySize: opts } : opts;
    const displaySize = options.displaySize ?? 72;
    this.lockScale = options.lockScale ?? 1;

    this.frames = frames.length > 0 ? frames : [Texture.EMPTY];
    const mid = Math.min(1, this.frames.length - 1);
    this.sprite = new Sprite(this.frames[mid]!);
    this.sprite.anchor.set(0.5);

    const maxDim = Math.max(this.sprite.texture.width, this.sprite.texture.height) || 1;

    if (options.lockScale !== undefined) {
      // Kit path: texture is a source-pixel cut; draw at shell scale on lock.
      // generateTexture(resolution:N) reports logical width = pixels/N — multiply
      // back so 1 source pixel maps to 1 local unit before shell scale.
      const texRes = this.sprite.texture.source?.resolution || 1;
      const drawScale = this.lockScale * texRes;
      this.sprite.scale.set(drawScale);
      const nativePx = maxDim * drawScale;
      const worldRoot = displaySize / Math.max(1, nativePx);
      this.root.scale.set(worldRoot);
    } else {
      const s = displaySize / maxDim;
      this.sprite.scale.set(s);
    }

    this.sprite.eventMode = 'static';
    this.root.eventMode = 'static';

    if (options.hitArea) {
      this.root.hitArea = options.hitArea;
    } else {
      this.root.hitArea = new Circle(0, 0, displaySize * 0.55);
    }

    this.root.addChild(this.sprite);
  }

  /** Pick tilt frame from horizontal drag velocity; falls back to rotation if only 1 frame. */
  public setTiltFromVelocity(vx: number): void {
    if (this.frames.length >= 3) {
      if (vx < -2) this.sprite.texture = this.frames[0]!;
      else if (vx > 2) this.sprite.texture = this.frames[2]!;
      else this.sprite.texture = this.frames[1]!;
      this.sprite.rotation = 0;
    } else {
      const tilt = Math.max(-0.35, Math.min(0.35, vx * 0.02));
      this.sprite.rotation = tilt;
    }
    this.lastX = this.root.x;
  }

  public notePositionForVelocity(): number {
    const vx = this.root.x - this.lastX;
    this.lastX = this.root.x;
    return vx;
  }

  public resetTilt(): void {
    if (this.frames.length >= 3) {
      this.sprite.texture = this.frames[Math.min(1, this.frames.length - 1)]!;
    }
    this.sprite.rotation = 0;
  }
}
