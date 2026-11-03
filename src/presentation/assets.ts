// src/presentation/assets.ts
//
// Pixi Assets bundle loader + strip slicing helpers.
import { Assets, Texture, Rectangle } from 'pixi.js';
import type { ArtManifest, ArtAssetRef } from '../schemas/WorldSchema';

export const DESIGN_W = 1280;
export const DESIGN_H = 720;
export const GROUND_Y = 520;

export type LoadedArt = {
  textures: Record<string, Texture>;
  strips: Record<string, Texture[]>;
};

function collectEntries(manifest: ArtManifest): Array<{ key: string; url: string; frames: number }> {
  const entries: Array<{ key: string; url: string; frames: number }> = [];
  const push = (key: string, ref: ArtAssetRef) => {
    entries.push({ key, url: ref.url, frames: ref.frames ?? 1 });
  };

  push('skyDay', manifest.skyDay);
  push('skyNight', manifest.skyNight);
  push('hillsFar', manifest.hillsFar);
  push('treesMid', manifest.treesMid);
  push('ground', manifest.ground);
  push('rock', manifest.rock);
  push('hollowTree', manifest.hollowTree);
  push('branch', manifest.branch);
  push('bush', manifest.bush);
  push('forkSign', manifest.forkSign);
  push('nightOwl', manifest.nightOwl);
  push('workbench', manifest.workbench);
  push('flashlightShell', manifest.flashlightShell);
  push('beamCone', manifest.beamCone);
  push('shadow', manifest.shadow);
  push('uiPanel', manifest.uiPanel);
  push('uiButtonBlue', manifest.uiButtonBlue);
  push('uiButtonGreen', manifest.uiButtonGreen);
  push('charIdle', manifest.charIdle);
  push('charWalk', manifest.charWalk);
  push('charLook', manifest.charLook);

  for (const [id, ref] of Object.entries(manifest.parts ?? {})) {
    push(id, ref);
  }

  return entries;
}

/** Load numbered strip frames written by scripts/process-assets.mjs (name_0.png …). */
async function loadStripFrames(baseUrl: string, frames: number): Promise<Texture[]> {
  if (frames <= 1) {
    return [Texture.from(baseUrl)];
  }
  // char_walk_0.png?v=4 style: replace frame index, preserve query string
  const match = baseUrl.match(/^(.*_)(\d+)(\.png)(\?.*)?$/i);
  const textures: Texture[] = [];
  if (match) {
    for (let i = 0; i < frames; i++) {
      const url = `${match[1]}${i}${match[3]}${match[4] ?? ''}`;
      textures.push(await Assets.load(url));
    }
    return textures;
  }
  // Fallback: slice one texture horizontally
  const tex = await Assets.load<Texture>(baseUrl);
  return sliceStrip(tex, frames);
}

export function sliceStrip(texture: Texture, frames: number): Texture[] {
  const w = texture.width;
  const h = texture.height;
  const fw = Math.floor(w / frames);
  const out: Texture[] = [];
  for (let i = 0; i < frames; i++) {
    out.push(
      new Texture({
        source: texture.source,
        frame: new Rectangle(i * fw, 0, fw, h),
      })
    );
  }
  return out;
}

export async function loadWorldArt(manifest: ArtManifest): Promise<LoadedArt> {
  const entries = collectEntries(manifest);
  const bundle: Record<string, string> = {};
  for (const e of entries) {
    bundle[e.key] = e.url;
  }
  Assets.addBundle('world1', bundle);
  const loaded = (await Assets.loadBundle('world1')) as Record<string, Texture>;

  const textures: Record<string, Texture> = { ...loaded };
  const strips: Record<string, Texture[]> = {};

  for (const e of entries) {
    if (e.frames > 1) {
      strips[e.key] = await loadStripFrames(e.url, e.frames);
    } else {
      strips[e.key] = [loaded[e.key]!];
    }
  }

  return { textures, strips };
}
