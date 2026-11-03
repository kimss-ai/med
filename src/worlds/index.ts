// src/worlds/index.ts
//
// World registry. Loads *.world.json via Vite glob, validates with zod.
import type { WorldConfig } from '../schemas/WorldSchema';
import { validateWorldConfig } from '../config/worldConfig.schema';

const modules = import.meta.glob('./*.world.json', { eager: true }) as Record<
  string,
  { default: unknown }
>;

const byId = new Map<string, WorldConfig>();
const order: string[] = [];

for (const [path, mod] of Object.entries(modules)) {
  const result = validateWorldConfig(mod.default);
  if (!result.ok) {
    const detail = result.issues.map((i) => `${i.path}: ${i.message}`).join('; ');
    throw new Error(`Invalid world config ${path}: ${detail}`);
  }
  const cfg = result.data;
  if (byId.has(cfg.worldId)) {
    throw new Error(`Duplicate worldId "${cfg.worldId}" in ${path}`);
  }
  byId.set(cfg.worldId, cfg);
  order.push(cfg.worldId);
}

export function listWorlds(): WorldConfig[] {
  return order.map((id) => byId.get(id)!);
}

export function getWorldConfig(worldId: string): WorldConfig {
  const cfg = byId.get(worldId);
  if (!cfg) {
    throw new Error(
      `Unknown world "${worldId}". Available: ${order.join(', ') || '(none)'}`
    );
  }
  return cfg;
}

/** Resolve world from `?world=` query param, falling back to the first registered world. */
export function resolveWorldFromUrl(search = window.location.search): WorldConfig {
  const worlds = listWorlds();
  if (worlds.length === 0) {
    throw new Error('No world configs found under src/worlds/*.world.json');
  }
  const param = new URLSearchParams(search).get('world');
  if (param && byId.has(param)) {
    return byId.get(param)!;
  }
  // Also allow short aliases like "world1" matching file stem conventions
  if (param) {
    const match = worlds.find(
      (w) => w.worldId === param || w.worldId.includes(param) || param.includes(w.worldId)
    );
    if (match) return match;
  }
  return worlds[0]!;
}
