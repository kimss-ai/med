// src/core/MagneticAssemblyEngine.ts
//
// Issue #1: Spring sockets, magnetic pull, hint glow.
// Presentation layer. May import pixi.js / gsap. Must never compute scores.
import { Container, FederatedPointerEvent, Point } from 'pixi.js';
import gsap from 'gsap';
import { TelemetryEngine } from './TelemetryEngine';

export interface SocketDefinition {
  id: string;
  localX: number;
  localY: number;
  requiredPredecessorId?: string;
  magneticRadiusPx: number;
}

export interface DraggablePart {
  id: string;
  targetSocketId: string;
  sprite: Container;
  homeX: number;
  homeY: number;
  initialRotation: number;
  isLocked: boolean;
  /** Optional base zIndex to restore after drag */
  baseZIndex?: number;
  /** Scale after locking into a socket. Default 1. */
  lockedScale?: number;
  /** Root scale while scattered in the world (restored on invalid drop). */
  homeScale?: number;
}

export class MagneticAssemblyEngine {
  private parentRig: Container;
  private sockets = new Map<string, SocketDefinition>();
  private parts = new Map<string, DraggablePart>();
  private lockedSockets = new Set<string>();
  private activePart: DraggablePart | null = null;
  private dragOffset = new Point();
  private lastDragX = 0;

  constructor(
    private stageId: string,
    parentRigContainer: Container,
    private telemetry: TelemetryEngine,
    private onAllPartsAssembled: () => void,
    /** Optional hook for fake-3D tilt frames during drag */
    private onDragMoveHook?: (partId: string, velocityX: number) => void,
    /** Fired when a part locks (e.g. hide procedural recess) */
    private onPartLocked?: (socketId: string, partId: string) => void
  ) {
    this.parentRig = parentRigContainer;
  }

  public registerSocket(socket: SocketDefinition): void {
    this.sockets.set(socket.id, socket);
  }

  public registerPart(part: DraggablePart): void {
    this.parts.set(part.id, part);
    part.sprite.eventMode = 'static';
    part.sprite.cursor = 'grab';
    part.sprite.position.set(part.homeX, part.homeY);
    part.sprite.rotation = part.initialRotation;
    if (part.baseZIndex === undefined) {
      part.baseZIndex = part.sprite.zIndex;
    }

    part.sprite.on('pointerdown', (e: FederatedPointerEvent) => this.onDragStart(e, part));
    part.sprite.on('globalpointermove', (e: FederatedPointerEvent) => this.onDragMove(e, part));
    part.sprite.on('pointerup', () => this.onDragEnd(part));
    part.sprite.on('pointerupoutside', () => this.onDragEnd(part));
  }

  private socketInParentSpace(socket: SocketDefinition, localParent: Container): Point {
    const global = this.parentRig.toGlobal(new Point(socket.localX, socket.localY));
    return localParent.toLocal(global);
  }

  private onDragStart(e: FederatedPointerEvent, part: DraggablePart): void {
    if (part.isLocked) return;

    // CRITICAL: telemetry before any tween
    this.telemetry.recordPartPickup(this.stageId, part.id);

    this.activePart = part;
    part.sprite.cursor = 'grabbing';
    this.lastDragX = part.sprite.x;

    if (part.sprite.parent) {
      part.sprite.parent.sortableChildren = true;
    }
    part.sprite.zIndex = 1000;

    gsap.killTweensOf(part.sprite);
    gsap.killTweensOf(part.sprite.scale);

    const localPos = e.getLocalPosition(part.sprite.parent!);
    this.dragOffset.set(localPos.x - part.sprite.x, localPos.y - part.sprite.y);

    const lift = (part.sprite.scale.x || 1) * 1.12;
    gsap.to(part.sprite.scale, { x: lift, y: lift, duration: 0.18, ease: 'back.out(2)' });
    gsap.to(part.sprite, { rotation: 0, duration: 0.2, ease: 'power2.out' });
  }

  private onDragMove(e: FederatedPointerEvent, part: DraggablePart): void {
    if (this.activePart !== part || part.isLocked) return;

    const newPos = e.getLocalPosition(part.sprite.parent!);
    let targetX = newPos.x - this.dragOffset.x;
    let targetY = newPos.y - this.dragOffset.y;

    const socket = this.sockets.get(part.targetSocketId);
    if (socket && this.isSocketUnlocked(socket)) {
      const socketLocal = this.socketInParentSpace(socket, part.sprite.parent!);
      const dist = Math.hypot(targetX - socketLocal.x, targetY - socketLocal.y);

      if (dist < socket.magneticRadiusPx * 1.4) {
        const pullStrength = 0.35 * (1 - dist / (socket.magneticRadiusPx * 1.4));
        targetX += (socketLocal.x - targetX) * pullStrength;
        targetY += (socketLocal.y - targetY) * pullStrength;
      }
    }

    const vx = targetX - this.lastDragX;
    this.lastDragX = targetX;
    this.onDragMoveHook?.(part.id, vx);

    part.sprite.position.set(targetX, targetY);
  }

  private onDragEnd(part: DraggablePart): void {
    if (this.activePart !== part || part.isLocked) return;
    this.activePart = null;
    part.sprite.cursor = 'grab';

    const socket = this.sockets.get(part.targetSocketId);
    if (!socket) return;

    const socketLocal = this.socketInParentSpace(socket, part.sprite.parent!);
    const dist = Math.hypot(part.sprite.x - socketLocal.x, part.sprite.y - socketLocal.y);

    if (dist <= socket.magneticRadiusPx && this.isSocketUnlocked(socket)) {
      this.lockPartIntoSocket(part, socket);
    } else {
      this.telemetry.recordInvalidDrop(this.stageId);
      part.sprite.zIndex = part.baseZIndex ?? 10;
      const homeScale = part.homeScale ?? 1;
      gsap.to(part.sprite.scale, { x: homeScale, y: homeScale, duration: 0.25 });
      gsap.to(part.sprite, {
        x: part.homeX,
        y: part.homeY,
        rotation: part.initialRotation,
        duration: 0.55,
        ease: 'elastic.out(1, 0.6)',
      });
    }
  }

  private isSocketUnlocked(socket: SocketDefinition): boolean {
    if (!socket.requiredPredecessorId) return true;
    return this.lockedSockets.has(socket.requiredPredecessorId);
  }

  private lockPartIntoSocket(part: DraggablePart, socket: SocketDefinition): void {
    part.isLocked = true;
    part.sprite.eventMode = 'none';
    this.lockedSockets.add(socket.id);

    const isFinalPart = this.lockedSockets.size === this.sockets.size;

    if (isFinalPart) {
      this.telemetry.markTaskCompleted(this.stageId);
    }

    const localInRig = this.parentRig.toLocal(part.sprite.getGlobalPosition());
    this.parentRig.addChild(part.sprite);
    part.sprite.position.set(localInRig.x, localInRig.y);
    part.sprite.zIndex = 10;

    this.onPartLocked?.(socket.id, part.id);

    const tl = gsap.timeline({
      onComplete: () => {
        if (isFinalPart) this.onAllPartsAssembled();
      },
    });

    const lockScale = part.lockedScale ?? 1.0;
    tl.to(
      part.sprite,
      {
        x: socket.localX,
        y: socket.localY,
        rotation: 0,
        duration: 0.24,
        ease: 'back.out(2.2)',
      },
      0
    )
      .to(
        part.sprite.scale,
        {
          x: lockScale,
          y: lockScale,
          duration: 0.24,
          ease: 'power2.out',
        },
        0
      )
      .fromTo(
        this.parentRig.scale,
        { x: 1.06, y: 0.95 },
        { x: 1.0, y: 1.0, duration: 0.35, ease: 'elastic.out(1.2, 0.4)' },
        0.18
      );
  }

  /**
   * Dev/test helper: instantly lock every unlocked part into its socket in
   * predecessor order (no pointer simulation). Still records telemetry timestamps.
   */
  public forceAssembleAll(): void {
    const ordered = Array.from(this.parts.values()).sort((a, b) => {
      const sa = this.sockets.get(a.targetSocketId);
      const sb = this.sockets.get(b.targetSocketId);
      if (!sa?.requiredPredecessorId && sb?.requiredPredecessorId) return -1;
      if (sa?.requiredPredecessorId && !sb?.requiredPredecessorId) return 1;
      return (sa?.localX ?? 0) - (sb?.localX ?? 0);
    });

    for (const part of ordered) {
      if (part.isLocked) continue;
      const socket = this.sockets.get(part.targetSocketId);
      if (!socket || !this.isSocketUnlocked(socket)) continue;
      this.telemetry.recordPartPickup(this.stageId, part.id);
      this.lockPartIntoSocket(part, socket);
    }
  }

  public triggerProgressiveHint(tier: 1 | 2 | 3): void {
    this.telemetry.recordHintTriggered(this.stageId, tier);
    const nextUnassembled = Array.from(this.parts.values()).find((p) => !p.isLocked);
    if (!nextUnassembled) return;

    if (tier === 1) {
      const s = nextUnassembled.sprite.scale.x || 1;
      gsap.to(nextUnassembled.sprite.scale, {
        x: s * 1.15,
        y: s * 1.15,
        duration: 0.4,
        yoyo: true,
        repeat: 3,
        ease: 'sine.inOut',
      });
    } else if (tier >= 2) {
      const socket = this.sockets.get(nextUnassembled.targetSocketId)!;
      const target = this.socketInParentSpace(socket, nextUnassembled.sprite.parent!);
      gsap.to(nextUnassembled.sprite, {
        x: nextUnassembled.homeX + (target.x - nextUnassembled.homeX) * 0.25,
        y: nextUnassembled.homeY + (target.y - nextUnassembled.homeY) * 0.25,
        duration: 0.5,
        yoyo: true,
        repeat: 1,
        ease: 'power2.inOut',
      });
    }
  }
}
