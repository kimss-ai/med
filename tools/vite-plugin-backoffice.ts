/**
 * Dev-only Vite plugin: backoffice API for reading/writing world JSON + assets.
 * apply: 'serve' — never included in production builds.
 */
import type { Plugin, ViteDevServer } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';
import { validateWorldConfig } from '../src/config/worldConfig.schema';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const WORLDS_DIR = path.join(ROOT, 'src', 'worlds');
const PUBLIC_ASSETS = path.join(ROOT, 'public', 'assets');

type ArtRef = { url: string; frames?: number };

function listWorldFiles(): Array<{ fileId: string; filePath: string }> {
  if (!fs.existsSync(WORLDS_DIR)) return [];
  return fs
    .readdirSync(WORLDS_DIR)
    .filter((f) => f.endsWith('.world.json'))
    .map((f) => ({
      fileId: f.replace(/\.world\.json$/, ''),
      filePath: path.join(WORLDS_DIR, f),
    }));
}

function resolveWorldFile(id: string): string | null {
  const direct = path.join(WORLDS_DIR, `${id}.world.json`);
  if (fs.existsSync(direct)) return direct;
  // Allow lookup by worldId field inside JSON
  for (const w of listWorldFiles()) {
    try {
      const raw = JSON.parse(fs.readFileSync(w.filePath, 'utf8')) as { worldId?: string };
      if (raw.worldId === id) return w.filePath;
    } catch {
      /* skip */
    }
  }
  return null;
}

function readJson(filePath: string): unknown {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function atomicWriteJson(filePath: string, data: unknown): void {
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, filePath);
}

function bumpUrlVersion(url: string): string {
  const base = url.split('?')[0] ?? url;
  const match = url.match(/[?&]v=(\d+)/);
  const next = match ? Number(match[1]) + 1 : 1;
  return `${base}?v=${next}`;
}

function getArtRef(
  art: Record<string, unknown>,
  slot: string
): { parent: Record<string, unknown>; key: string; ref: ArtRef } | null {
  if (slot.startsWith('parts.')) {
    const partId = slot.slice('parts.'.length);
    const parts = art.parts as Record<string, ArtRef> | undefined;
    if (!parts || !parts[partId]) return null;
    return { parent: parts as unknown as Record<string, unknown>, key: partId, ref: parts[partId]! };
  }
  const ref = art[slot] as ArtRef | undefined;
  if (!ref || typeof ref.url !== 'string') return null;
  return { parent: art, key: slot, ref };
}

function urlToPublicPath(url: string): string {
  const clean = (url.split('?')[0] ?? url).replace(/^\//, '');
  return path.join(ROOT, 'public', clean);
}

function basenameFromUrl(url: string): string {
  const clean = (url.split('?')[0] ?? url).replace(/\\/g, '/');
  return path.basename(clean);
}

function stemWithoutFrame(filename: string): string {
  // part_battery_0.png -> part_battery ; sky_day.png -> sky_day
  return filename.replace(/_\d+\.png$/i, '').replace(/\.png$/i, '');
}

async function loadChroma() {
  const chromaPath = path.join(ROOT, 'scripts', 'lib', 'chroma.mjs');
  return import(pathToFileURL(chromaPath).href) as Promise<{
    chromaKey: (input: Buffer | string, outputPath: string) => Promise<void>;
    copyOpaque: (input: Buffer | string, outputPath: string) => Promise<void>;
    sliceStrip: (
      input: Buffer | string,
      outDir: string,
      baseName: string,
      frames: number
    ) => Promise<void>;
  }>;
}

function sendJson(res: import('http').ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

async function readBody(req: import('http').IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

function attachApi(server: ViteDevServer): void {
  server.middlewares.use(async (req, res, next) => {
    const url = req.url ?? '';
    if (!url.startsWith('/__backoffice/api/')) {
      next();
      return;
    }

    try {
      // GET /__backoffice/api/worlds
      if (req.method === 'GET' && url === '/__backoffice/api/worlds') {
        const worlds = listWorldFiles().map((w) => {
          const raw = readJson(w.filePath) as { worldId?: string };
          return { fileId: w.fileId, worldId: raw.worldId ?? w.fileId };
        });
        sendJson(res, 200, { worlds });
        return;
      }

      // GET /__backoffice/api/worlds/:id
      const getMatch = url.match(/^\/__backoffice\/api\/worlds\/([^/?]+)$/);
      if (req.method === 'GET' && getMatch) {
        const id = decodeURIComponent(getMatch[1]!);
        const filePath = resolveWorldFile(id);
        if (!filePath) {
          sendJson(res, 404, { error: `World not found: ${id}` });
          return;
        }
        sendJson(res, 200, readJson(filePath));
        return;
      }

      // PUT /__backoffice/api/worlds/:id
      if (req.method === 'PUT' && getMatch) {
        const id = decodeURIComponent(getMatch[1]!);
        const filePath = resolveWorldFile(id) ?? path.join(WORLDS_DIR, `${id}.world.json`);
        const body = JSON.parse(await readBody(req));
        const result = validateWorldConfig(body);
        if (!result.ok) {
          sendJson(res, 400, { error: 'Validation failed', issues: result.issues });
          return;
        }
        fs.mkdirSync(WORLDS_DIR, { recursive: true });
        atomicWriteJson(filePath, result.data);
        sendJson(res, 200, { ok: true, worldId: result.data.worldId, fileId: path.basename(filePath, '.world.json') });
        return;
      }

      // POST /__backoffice/api/worlds/:id/assets/:slot
      const assetMatch = url.match(/^\/__backoffice\/api\/worlds\/([^/]+)\/assets\/(.+)$/);
      if (req.method === 'POST' && assetMatch) {
        const id = decodeURIComponent(assetMatch[1]!);
        const slot = decodeURIComponent(assetMatch[2]!);
        const filePath = resolveWorldFile(id);
        if (!filePath) {
          sendJson(res, 404, { error: `World not found: ${id}` });
          return;
        }
        const cfg = readJson(filePath) as {
          worldId: string;
          art: Record<string, unknown>;
        };
        const artHit = getArtRef(cfg.art, slot);
        if (!artHit) {
          sendJson(res, 400, { error: `Unknown art slot: ${slot}` });
          return;
        }

        const payload = JSON.parse(await readBody(req)) as {
          pngBase64?: string;
          frames?: number;
          chromaKey?: boolean;
        };
        if (!payload.pngBase64) {
          sendJson(res, 400, { error: 'pngBase64 required' });
          return;
        }

        const b64 = payload.pngBase64.replace(/^data:image\/\w+;base64,/, '');
        const buffer = Buffer.from(b64, 'base64');
        const frames = payload.frames ?? artHit.ref.frames ?? 1;
        const useChroma = payload.chromaKey !== false;

        const existingUrl = artHit.ref.url;
        const publicFile = urlToPublicPath(existingUrl);
        const outDir = path.dirname(publicFile);
        fs.mkdirSync(outDir, { recursive: true });

        const fileName = basenameFromUrl(existingUrl);
        const stem = stemWithoutFrame(fileName);
        const { chromaKey, copyOpaque, sliceStrip } = await loadChroma();

        if (frames > 1) {
          if (useChroma) {
            await sliceStrip(buffer, outDir, stem, frames);
          } else {
            // Write opaque frames without chroma
            const sharp = (await import('sharp')).default;
            const meta = await sharp(buffer).metadata();
            const fw = Math.floor((meta.width ?? 0) / frames);
            const h = meta.height ?? 0;
            for (let i = 0; i < frames; i++) {
              await sharp(buffer)
                .extract({ left: i * fw, top: 0, width: fw, height: h })
                .png()
                .toFile(path.join(outDir, `${stem}_${i}.png`));
            }
          }
        } else {
          const outPath = path.join(outDir, `${stem}.png`.replace(/\.png\.png$/, '.png'));
          // Prefer keeping original filename pattern (may already include _0)
          const singleOut = path.join(outDir, fileName.replace(/\?.*$/, ''));
          if (useChroma) {
            await chromaKey(buffer, singleOut);
          } else {
            await copyOpaque(buffer, singleOut);
          }
          void outPath;
        }

        const bumped = bumpUrlVersion(existingUrl);
        // Preserve anchors (and any other metadata) when replacing the image file
        const updatedRef: ArtRef = {
          ...artHit.ref,
          url: bumped,
          frames,
        };
        artHit.parent[artHit.key] = updatedRef;
        atomicWriteJson(filePath, cfg);

        sendJson(res, 200, { ok: true, slot, url: bumped, frames });
        return;
      }

      sendJson(res, 404, { error: 'Unknown backoffice API route' });
    } catch (err) {
      console.error('[backoffice]', err);
      sendJson(res, 500, { error: String(err) });
    }
  });
}

export function backofficePlugin(): Plugin {
  return {
    name: 'vite-plugin-backoffice',
    apply: 'serve',
    configureServer(server) {
      attachApi(server);
    },
  };
}

// Silence unused import warning for PUBLIC_ASSETS when tree-shaken differently
void PUBLIC_ASSETS;
