// src/presentation/AssemblyKit.ts
//
// Cut part textures + procedural recesses from one complete-object image
// and its authored anchors. Fit is correct by construction.
import {
  Circle,
  Container,
  Graphics,
  Polygon,
  Rectangle,
  Sprite,
  Texture,
  type Renderer,
} from 'pixi.js';
import type { AssetAnchor, AnchorShape } from '../schemas/WorldSchema';
import { anchorToLocal } from '../core/anchors';

export type PartHitArea = Circle | Polygon | Rectangle;

export interface KitPart {
  anchorId: string;
  texture: Texture;
  hitArea: PartHitArea;
  /** Center of the cut in source-image pixels */
  sourceX: number;
  sourceY: number;
  /** Half-extents of the cut frame in source pixels */
  halfW: number;
  halfH: number;
}

export interface AssemblyKit {
  shell: Container;
  /** Rig-local poses for each anchor id */
  localPoses: Map<string, { x: number; y: number; rotation: number }>;
  parts: Map<string, KitPart>;
  hideRecess: (anchorId: string) => void;
  showRecess: (anchorId: string) => void;
  destroy: () => void;
}

function shapeBounds(shape: AnchorShape | undefined): { halfW: number; halfH: number } {
  if (!shape) return { halfW: 48, halfH: 48 };
  if (shape.kind === 'circle') return { halfW: shape.r, halfH: shape.r };
  if (shape.kind === 'rect') return { halfW: shape.w / 2, halfH: shape.h / 2 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of shape.points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return { halfW: Math.max(8, (maxX - minX) / 2), halfH: Math.max(8, (maxY - minY) / 2) };
}

function drawShapeMask(g: Graphics, shape: AnchorShape | undefined, cx: number, cy: number): void {
  if (!shape || shape.kind === 'circle') {
    const r = shape && shape.kind === 'circle' ? shape.r : 48;
    g.circle(cx, cy, r).fill(0xffffff);
    return;
  }
  if (shape.kind === 'rect') {
    g.roundRect(cx - shape.w / 2, cy - shape.h / 2, shape.w, shape.h, 4).fill(0xffffff);
    return;
  }
  if (shape.points.length < 3) {
    g.circle(cx, cy, 48).fill(0xffffff);
    return;
  }
  const pts = shape.points.flatMap((p) => [cx + p.x, cy + p.y]);
  g.poly(pts).fill(0xffffff);
}

function hitAreaForShape(shape: AnchorShape | undefined, scale: number): PartHitArea {
  if (!shape || shape.kind === 'circle') {
    const r = (shape && shape.kind === 'circle' ? shape.r : 48) * scale;
    return new Circle(0, 0, r);
  }
  if (shape.kind === 'rect') {
    return new Rectangle(
      (-shape.w / 2) * scale,
      (-shape.h / 2) * scale,
      shape.w * scale,
      shape.h * scale
    );
  }
  const pts = shape.points.flatMap((p) => [p.x * scale, p.y * scale]);
  return new Polygon(pts);
}

function drawRecess(g: Graphics, shape: AnchorShape | undefined): void {
  // Dark cavity
  if (!shape || shape.kind === 'circle') {
    const r = shape && shape.kind === 'circle' ? shape.r : 48;
    g.circle(0, 0, r).fill({ color: 0x0a0a0c, alpha: 0.92 });
    g.circle(0, 0, r * 0.92).stroke({ width: Math.max(2, r * 0.08), color: 0x000000, alpha: 0.45 });
    g.circle(-r * 0.15, -r * 0.18, r * 0.55).fill({ color: 0xffffff, alpha: 0.06 });
    return;
  }
  if (shape.kind === 'rect') {
    g.roundRect(-shape.w / 2, -shape.h / 2, shape.w, shape.h, 4).fill({
      color: 0x0a0a0c,
      alpha: 0.92,
    });
    return;
  }
  const pts = shape.points.flatMap((p) => [p.x, p.y]);
  g.poly(pts).fill({ color: 0x0a0a0c, alpha: 0.92 });
}

export async function buildAssemblyKit(
  renderer: Renderer,
  source: Texture,
  anchors: AssetAnchor[],
  scale = 1
): Promise<AssemblyKit> {
  const texW = source.width;
  const texH = source.height;

  const shell = new Container();
  shell.sortableChildren = true;
  shell.eventMode = 'none';

  const base = new Sprite(source);
  base.anchor.set(0.5);
  base.scale.set(scale);
  base.zIndex = 0;
  base.eventMode = 'none';
  shell.addChild(base);

  const localPoses = new Map<string, { x: number; y: number; rotation: number }>();
  const recesses = new Map<string, Graphics>();
  const parts = new Map<string, KitPart>();

  for (const anchor of anchors) {
    const pose = anchorToLocal(anchor, texW, texH, { x: 0.5, y: 0.5 }, scale);
    localPoses.set(anchor.id, { x: pose.localX, y: pose.localY, rotation: pose.rotation });

    const recess = new Graphics();
    drawRecess(recess, anchor.shape);
    recess.position.set(pose.localX, pose.localY);
    recess.rotation = pose.rotation;
    recess.scale.set(scale);
    recess.zIndex = 5;
    recess.eventMode = 'none';
    shell.addChild(recess);
    recesses.set(anchor.id, recess);

    // Cut a square frame around the anchor from the source texture
    const { halfW, halfH } = shapeBounds(anchor.shape);
    const pad = 2;
    const left = Math.max(0, Math.floor(anchor.x - halfW - pad));
    const top = Math.max(0, Math.floor(anchor.y - halfH - pad));
    const right = Math.min(texW, Math.ceil(anchor.x + halfW + pad));
    const bottom = Math.min(texH, Math.ceil(anchor.y + halfH + pad));
    const fw = Math.max(1, right - left);
    const fh = Math.max(1, bottom - top);

    const cutContainer = new Container();
    const srcSprite = new Sprite(source);
    srcSprite.position.set(-left, -top);

    const mask = new Graphics();
    // Mask in cutContainer space: anchor center relative to top-left of frame
    drawShapeMask(mask, anchor.shape, anchor.x - left, anchor.y - top);
    cutContainer.addChild(srcSprite);
    cutContainer.addChild(mask);
    cutContainer.mask = mask;

    const generated = renderer.textureGenerator.generateTexture({
      target: cutContainer,
      frame: new Rectangle(0, 0, fw, fh),
      resolution: 2,
      antialias: true,
    });

    // Hit area is in part-root local space (anchor at 0,0 after we shift the sprite)
    const hit = hitAreaForShape(anchor.shape, 1);

    parts.set(anchor.id, {
      anchorId: anchor.id,
      texture: generated,
      hitArea: hit,
      sourceX: anchor.x,
      sourceY: anchor.y,
      halfW: fw / 2,
      halfH: fh / 2,
    });
  }

  return {
    shell,
    localPoses,
    parts,
    hideRecess: (id) => {
      const r = recesses.get(id);
      if (r) r.visible = false;
    },
    showRecess: (id) => {
      const r = recesses.get(id);
      if (r) r.visible = true;
    },
    destroy: () => {
      for (const p of parts.values()) {
        p.texture.destroy(true);
      }
      shell.destroy({ children: true });
    },
  };
}
