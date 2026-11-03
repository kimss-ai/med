import type { WorldConfig } from '../schemas/WorldSchema';
import type { ValidationIssue } from '../config/worldConfig.schema';

export type WorldListItem = { fileId: string; worldId: string };

export async function listWorlds(): Promise<WorldListItem[]> {
  const res = await fetch('/__backoffice/api/worlds');
  if (!res.ok) throw new Error(`listWorlds failed: ${res.status}`);
  const data = (await res.json()) as { worlds: WorldListItem[] };
  return data.worlds;
}

export async function getWorld(id: string): Promise<WorldConfig> {
  const res = await fetch(`/__backoffice/api/worlds/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`getWorld failed: ${res.status}`);
  return (await res.json()) as WorldConfig;
}

export type SaveResult =
  | { ok: true; worldId: string; fileId: string }
  | { ok: false; issues: ValidationIssue[]; error?: string };

export async function saveWorld(id: string, cfg: WorldConfig): Promise<SaveResult> {
  const res = await fetch(`/__backoffice/api/worlds/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cfg),
  });
  const data = await res.json();
  if (!res.ok) {
    return {
      ok: false,
      issues: (data.issues as ValidationIssue[]) ?? [],
      error: data.error as string | undefined,
    };
  }
  return { ok: true, worldId: data.worldId, fileId: data.fileId };
}

export async function uploadAsset(
  worldId: string,
  slot: string,
  file: File,
  opts: { frames: number; chromaKey: boolean }
): Promise<{ url: string; frames: number }> {
  const pngBase64 = await fileToBase64(file);
  const res = await fetch(
    `/__backoffice/api/worlds/${encodeURIComponent(worldId)}/assets/${encodeURIComponent(slot)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pngBase64,
        frames: opts.frames,
        chromaKey: opts.chromaKey,
      }),
    }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `upload failed: ${res.status}`);
  return { url: data.url as string, frames: data.frames as number };
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
