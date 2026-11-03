// src/presentation/CharacterSprite.ts
//
// Persistent character overlay: AnimatedSprite + soft shadow.
// States swap textures WITHOUT recreating the sprite or resetting walk frames across stages.
import { Container, Sprite, AnimatedSprite, Texture } from 'pixi.js';
import gsap from 'gsap';

export type CharacterAnimState = 'idle' | 'walk' | 'wait';

export class CharacterSprite {
  public readonly root = new Container();
  private anim: AnimatedSprite;
  private shadow: Sprite;
  private state: CharacterAnimState = 'idle';
  private idleFrames: Texture[];
  private walkFrames: Texture[];
  private bobTween: gsap.core.Tween | null = null;
  private facingTween: gsap.core.Tween | null = null;
  /** Preserve walk frame index when pausing/resuming walk */
  private walkFrameIndex = 0;
  private baseScale = 1;

  constructor(
    idleFrames: Texture[],
    walkFrames: Texture[],
    _lookFrames: Texture[],
    shadowTexture: Texture
  ) {
    this.idleFrames = idleFrames;
    this.walkFrames = walkFrames.length > 0 ? walkFrames : idleFrames;
    // lookFrames intentionally unused — cycling L/R frames caused headache-inducing spin

    this.shadow = new Sprite(shadowTexture);
    this.shadow.anchor.set(0.5, 0.5);
    this.shadow.alpha = 0.45;
    this.shadow.scale.set(0.55, 0.25);
    this.shadow.y = 8;
    this.shadow.eventMode = 'none';
    this.root.addChild(this.shadow);

    this.anim = new AnimatedSprite(this.idleFrames);
    this.anim.anchor.set(0.5, 1);
    this.anim.animationSpeed = 0.08;
    this.anim.play();
    this.root.addChild(this.anim);

    this.bobTween = gsap.to(this.anim, {
      y: -4,
      duration: 0.55,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    });
  }

  public get x(): number {
    return this.root.x;
  }
  public set x(v: number) {
    this.root.x = v;
  }
  public get y(): number {
    return this.root.y;
  }
  public set y(v: number) {
    this.root.y = v;
  }

  public get rig(): Container {
    return this.root;
  }

  public setFacing(dir: 1 | -1): void {
    this.facingTween?.kill();
    this.anim.scale.x = this.baseScale * dir;
  }

  public setState(next: CharacterAnimState): void {
    if (next === this.state) return;

    if (this.state === 'walk') {
      this.walkFrameIndex = this.anim.currentFrame;
    }

    this.state = next;
    this.facingTween?.kill();

    if (next === 'walk') {
      this.anim.textures = this.walkFrames;
      this.anim.gotoAndPlay(Math.min(this.walkFrameIndex, this.walkFrames.length - 1));
      this.anim.animationSpeed = 0.18;
      this.bobTween?.kill();
      this.bobTween = gsap.to(this.anim, {
        y: -10,
        duration: 0.22,
        yoyo: true,
        repeat: -1,
        ease: 'sine.inOut',
      });
    } else if (next === 'wait') {
      // Calm waiting pose at the fork: idle frame, facing right, gentle bob only.
      // NEVER flip between left/right look frames (that caused the spin).
      this.anim.textures = this.idleFrames;
      this.anim.gotoAndStop(0);
      this.anim.scale.x = this.baseScale; // face right
      this.anim.y = 0;
      this.bobTween?.kill();
      this.bobTween = gsap.to(this.anim, {
        y: -3,
        duration: 0.9,
        yoyo: true,
        repeat: -1,
        ease: 'sine.inOut',
      });
    } else {
      this.anim.textures = this.idleFrames;
      this.anim.gotoAndPlay(0);
      this.anim.animationSpeed = 0.08;
      this.bobTween?.kill();
      this.bobTween = gsap.to(this.anim, {
        y: -4,
        duration: 0.55,
        yoyo: true,
        repeat: -1,
        ease: 'sine.inOut',
      });
    }
  }

  public fitHeight(targetHeight: number): void {
    const h = this.anim.texture.height || 1;
    this.baseScale = targetHeight / h;
    this.anim.scale.set(this.baseScale);
  }
}
