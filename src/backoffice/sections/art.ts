import type { ArtAssetRef, WorldConfig } from '../../schemas/WorldSchema';
import { uploadAsset } from '../api';

type OnChange = () => void;

function listSlots(cfg: WorldConfig): Array<{ slot: string; ref: ArtAssetRef }> {
  const out: Array<{ slot: string; ref: ArtAssetRef }> = [];
  const art = cfg.art;
  const keys = [
    'skyDay',
    'skyNight',
    'hillsFar',
    'treesMid',
    'ground',
    'rock',
    'hollowTree',
    'branch',
    'bush',
    'forkSign',
    'nightOwl',
    'workbench',
    'flashlightShell',
    'beamCone',
    'shadow',
    'uiPanel',
    'uiButtonBlue',
    'uiButtonGreen',
    'charIdle',
    'charWalk',
    'charLook',
  ] as const;
  for (const k of keys) {
    out.push({ slot: k, ref: art[k] });
  }
  for (const [id, ref] of Object.entries(art.parts ?? {})) {
    out.push({ slot: `parts.${id}`, ref });
  }
  return out;
}

export function renderArt(
  panel: HTMLElement,
  cfg: WorldConfig,
  worldKey: string,
  onChange: OnChange,
  remount: () => void
): void {
  panel.innerHTML = '';
  const h = document.createElement('h2');
  h.textContent = 'Art assets';
  panel.appendChild(h);

  const note = document.createElement('p');
  note.style.cssText = 'color:var(--muted);font-size:13px;margin:0 0 12px;';
  note.textContent =
    'Replace a PNG to write into public/assets and bump the cache-bust version in the world JSON.';
  panel.appendChild(note);

  const grid = document.createElement('div');
  grid.className = 'bo-art-grid';
  panel.appendChild(grid);

  for (const { slot, ref } of listSlots(cfg)) {
    const card = document.createElement('div');
    card.className = 'bo-art-card';

    const title = document.createElement('div');
    title.className = 'bo-art-slot';
    title.textContent = slot;
    card.appendChild(title);

    const img = document.createElement('img');
    img.src = ref.url;
    img.alt = slot;
    card.appendChild(img);

    const framesWrap = document.createElement('div');
    framesWrap.className = 'bo-field';
    const flab = document.createElement('label');
    flab.textContent = 'Frames';
    framesWrap.appendChild(flab);
    const framesInput = document.createElement('input');
    framesInput.type = 'number';
    framesInput.min = '1';
    framesInput.value = String(ref.frames ?? 1);
    framesInput.addEventListener('input', () => {
      const n = Math.max(1, Number(framesInput.value) || 1);
      if (slot.startsWith('parts.')) {
        const id = slot.slice('parts.'.length);
        cfg.art.parts = cfg.art.parts ?? {};
        cfg.art.parts[id] = { ...cfg.art.parts[id]!, frames: n };
      } else {
        const artMap = cfg.art as unknown as Record<string, ArtAssetRef>;
        const current = artMap[slot]!;
        artMap[slot] = { ...current, frames: n };
      }
      onChange();
    });
    framesWrap.appendChild(framesInput);
    card.appendChild(framesWrap);

    const anchorCount = ref.anchors?.length ?? 0;
    const badge = document.createElement('div');
    badge.style.cssText = 'font-size:12px;color:var(--muted);margin:4px 0;';
    badge.textContent = `Anchors: ${anchorCount}`;
    card.appendChild(badge);

    const chromaLabel = document.createElement('label');
    chromaLabel.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:12px;margin:6px 0;';
    const chroma = document.createElement('input');
    chroma.type = 'checkbox';
    chroma.checked = true;
    chromaLabel.appendChild(chroma);
    chromaLabel.appendChild(document.createTextNode('Chroma-key'));
    card.appendChild(chromaLabel);

    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'image/png,image/jpeg,image/webp';
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (!f) return;
      try {
        const frames = Math.max(1, Number(framesInput.value) || 1);
        const result = await uploadAsset(worldKey, slot, f, {
          frames,
          chromaKey: chroma.checked,
        });
        if (slot.startsWith('parts.')) {
          const id = slot.slice('parts.'.length);
          cfg.art.parts = cfg.art.parts ?? {};
          cfg.art.parts[id] = {
            ...cfg.art.parts[id],
            url: result.url,
            frames: result.frames,
          };
        } else {
          const artMap = cfg.art as unknown as Record<string, ArtAssetRef>;
          artMap[slot] = {
            ...artMap[slot],
            url: result.url,
            frames: result.frames,
          };
        }
        onChange();
        remount();
      } catch (err) {
        alert(`Upload failed: ${err}`);
      }
    });
    card.appendChild(file);

    grid.appendChild(card);
  }
}
