// src/core/anchors.ts
//
// Pure helpers: convert authored source-image anchors into rig-local socket coords.
// MUST NOT import pixi.js / gsap.
import type { AssetAnchor, SocketConfig, Vec2 } from '../schemas/WorldSchema';

export interface LocalPose {
  localX: number;
  localY: number;
  rotation: number;
}

export interface ResolvedSocket {
  id: string;
  localX: number;
  localY: number;
  magneticRadiusPx: number;
  requiredPredecessorId?: string;
  rotation: number;
}

/**
 * Map an anchor (source-image pixels, top-left origin) into sprite-local coords
 * when the sprite uses the given normalized anchor + uniform scale.
 */
export function anchorToLocal(
  anchor: AssetAnchor,
  texW: number,
  texH: number,
  spriteAnchor: Vec2 = { x: 0.5, y: 0.5 },
  scale = 1
): LocalPose {
  const ox = texW * spriteAnchor.x;
  const oy = texH * spriteAnchor.y;
  return {
    localX: (anchor.x - ox) * scale,
    localY: (anchor.y - oy) * scale,
    rotation: anchor.rotation ?? 0,
  };
}

/** Default magnetic radius from circle/rect shape (scaled), with a soft pad. */
export function magneticRadiusFromAnchor(anchor: AssetAnchor, scale = 1): number {
  const shape = anchor.shape;
  if (!shape) return 48 * scale;
  if (shape.kind === 'circle') return Math.max(24, shape.r * scale * 1.1);
  if (shape.kind === 'rect') {
    return Math.max(24, (Math.min(shape.w, shape.h) / 2) * scale * 1.1);
  }
  // polygon: use average distance from centroid
  const pts = shape.points;
  if (pts.length === 0) return 48 * scale;
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  const avg =
    pts.reduce((s, p) => s + Math.hypot(p.x - cx, p.y - cy), 0) / pts.length;
  return Math.max(24, avg * scale * 1.1);
}

export function findAnchor(
  anchors: AssetAnchor[] | undefined,
  id: string
): AssetAnchor | undefined {
  return anchors?.find((a) => a.id === id);
}

/**
 * Resolve a SocketConfig to concrete local coords.
 * Prefer anchorId when present; otherwise require localX/localY/magneticRadiusPx.
 */
export function socketFromAnchor(
  socket: SocketConfig,
  anchors: AssetAnchor[] | undefined,
  texW: number,
  texH: number,
  spriteAnchor: Vec2 = { x: 0.5, y: 0.5 },
  scale = 1
): ResolvedSocket {
  if (socket.anchorId) {
    const anchor = findAnchor(anchors, socket.anchorId);
    if (!anchor) {
      throw new Error(
        `Socket "${socket.id}" references missing anchor "${socket.anchorId}"`
      );
    }
    const pose = anchorToLocal(anchor, texW, texH, spriteAnchor, scale);
    return {
      id: socket.id,
      localX: pose.localX,
      localY: pose.localY,
      magneticRadiusPx:
        socket.magneticRadiusPx ?? magneticRadiusFromAnchor(anchor, scale),
      requiredPredecessorId: socket.requiredPredecessorId,
      rotation: pose.rotation,
    };
  }

  if (
    socket.localX === undefined ||
    socket.localY === undefined ||
    socket.magneticRadiusPx === undefined
  ) {
    throw new Error(
      `Socket "${socket.id}" needs either anchorId or localX/localY/magneticRadiusPx`
    );
  }

  return {
    id: socket.id,
    localX: socket.localX,
    localY: socket.localY,
    magneticRadiusPx: socket.magneticRadiusPx,
    requiredPredecessorId: socket.requiredPredecessorId,
    rotation: 0,
  };
}

/** Uniformly scale anchor positions/shapes when an art asset is replaced at a new size. */
export function rescaleAnchors(
  anchors: AssetAnchor[],
  fromW: number,
  fromH: number,
  toW: number,
  toH: number
): AssetAnchor[] {
  if (fromW <= 0 || fromH <= 0) return anchors.map((a) => ({ ...a }));
  const sx = toW / fromW;
  const sy = toH / fromH;
  return anchors.map((a) => {
    const next: AssetAnchor = {
      ...a,
      x: a.x * sx,
      y: a.y * sy,
    };
    if (a.shape?.kind === 'circle') {
      next.shape = { kind: 'circle', r: a.shape.r * ((sx + sy) / 2) };
    } else if (a.shape?.kind === 'rect') {
      next.shape = { kind: 'rect', w: a.shape.w * sx, h: a.shape.h * sy };
    } else if (a.shape?.kind === 'polygon') {
      next.shape = {
        kind: 'polygon',
        points: a.shape.points.map((p) => ({ x: p.x * sx, y: p.y * sy })),
      };
    }
    return next;
  });
}
