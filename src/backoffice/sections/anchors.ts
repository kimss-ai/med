// Backoffice Anchors tab — author attachment points on raster art (no pixi/gsap).
import type { ArtAssetRef, AssetAnchor, WorldConfig } from '../../schemas/WorldSchema';

type OnChange = () => void;

const ART_KEYS = [
  'flashlightShell',
  'forkSign',
  'rock',
  'hollowTree',
  'branch',
  'bush',
  'workbench',
  'nightOwl',
] as const;

let selectedArtKey = 'flashlightShell';

export function setAnchorsArtKey(key: string): void {
  selectedArtKey = key;
}

export function renderAnchors(
  panel: HTMLElement,
  cfg: WorldConfig,
  onChange: OnChange,
  remount: () => void
): void {
  panel.innerHTML = '';
  const h = document.createElement('h2');
  h.textContent = 'Anchors';
  panel.appendChild(h);

  const note = document.createElement('p');
  note.style.cssText = 'color:var(--muted);font-size:13px;margin:0 0 12px;';
  note.textContent =
    'Click the image to add a circle anchor. Drag to move. Edit id / radius / rotation below. Save writes to world JSON.';
  panel.appendChild(note);

  const artMap = cfg.art as unknown as Record<string, ArtAssetRef>;
  let artKey = artMap[selectedArtKey] ? selectedArtKey : 'flashlightShell';
  if (!artMap[artKey]) artKey = ART_KEYS.find((k) => artMap[k]) ?? 'flashlightShell';
  selectedArtKey = artKey;

  const picker = document.createElement('select');
  for (const k of ART_KEYS) {
    if (!artMap[k]) continue;
    const opt = document.createElement('option');
    opt.value = k;
    opt.textContent = k;
    picker.appendChild(opt);
  }
  picker.value = artKey;
  picker.addEventListener('change', () => {
    selectedArtKey = picker.value;
    remount();
  });
  const pickerWrap = document.createElement('div');
  pickerWrap.className = 'bo-field';
  const pl = document.createElement('label');
  pl.textContent = 'Art asset';
  pickerWrap.appendChild(pl);
  pickerWrap.appendChild(picker);
  panel.appendChild(pickerWrap);

  const ref = artMap[artKey]!;
  if (!ref.anchors) ref.anchors = [];

  const stage = document.createElement('div');
  stage.style.cssText =
    'position:relative;max-width:100%;border:1px solid var(--border,#333);border-radius:8px;overflow:hidden;background:#111;';
  const img = document.createElement('img');
  img.src = ref.url;
  img.alt = artKey;
  img.style.cssText = 'display:block;max-width:100%;height:auto;cursor:crosshair;';
  stage.appendChild(img);

  const overlay = document.createElement('canvas');
  overlay.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;cursor:crosshair;';
  stage.appendChild(overlay);
  panel.appendChild(stage);

  let dragId: string | null = null;

  const syncCanvas = () => {
    const w = img.clientWidth;
    const h = img.clientHeight;
    if (!w || !h) return;
    overlay.width = w;
    overlay.height = h;
    const ctx = overlay.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);
    const sx = w / (img.naturalWidth || 1);
    const sy = h / (img.naturalHeight || 1);
    for (const a of ref.anchors ?? []) {
      const px = a.x * sx;
      const py = a.y * sy;
      const r =
        a.shape?.kind === 'circle' ? a.shape.r * sx : a.shape?.kind === 'rect' ? (a.shape.w / 2) * sx : 20 * sx;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(6, r), 0, Math.PI * 2);
      ctx.strokeStyle = '#ff4dd2';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px, py);
      const rot = a.rotation ?? 0;
      ctx.lineTo(px + Math.cos(rot) * (r + 12), py + Math.sin(rot) * (r + 12));
      ctx.strokeStyle = '#4dffe0';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '12px system-ui';
      ctx.fillText(a.id, px + 8, py - 8);
    }
  };

  img.addEventListener('load', syncCanvas);
  window.addEventListener('resize', syncCanvas);
  requestAnimationFrame(syncCanvas);

  const toSource = (clientX: number, clientY: number) => {
    const rect = overlay.getBoundingClientRect();
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    return {
      x: nx * (img.naturalWidth || 1),
      y: ny * (img.naturalHeight || 1),
    };
  };

  overlay.addEventListener('pointerdown', (e) => {
    const p = toSource(e.clientX, e.clientY);
    const sx = overlay.width / (img.naturalWidth || 1);
    const hit = (ref.anchors ?? []).find((a) => {
      const r = a.shape?.kind === 'circle' ? a.shape.r : 24;
      return Math.hypot(a.x - p.x, a.y - p.y) <= r + 12 / sx;
    });
    if (hit) {
      dragId = hit.id;
      overlay.setPointerCapture(e.pointerId);
      return;
    }
    const id = `anchor_${(ref.anchors?.length ?? 0) + 1}`;
    const a: AssetAnchor = {
      id,
      x: p.x,
      y: p.y,
      shape: { kind: 'circle', r: 36 },
    };
    ref.anchors = [...(ref.anchors ?? []), a];
    onChange();
    remount();
  });

  overlay.addEventListener('pointermove', (e) => {
    if (!dragId) return;
    const a = ref.anchors?.find((x) => x.id === dragId);
    if (!a) return;
    const p = toSource(e.clientX, e.clientY);
    a.x = p.x;
    a.y = p.y;
    syncCanvas();
    onChange();
  });

  overlay.addEventListener('pointerup', () => {
    dragId = null;
  });

  const list = document.createElement('div');
  list.style.cssText = 'margin-top:12px;display:flex;flex-direction:column;gap:8px;';
  for (const a of ref.anchors) {
    const row = document.createElement('div');
    row.className = 'bo-grid-2';
    row.style.gap = '8px';

    const idIn = document.createElement('input');
    idIn.type = 'text';
    idIn.value = a.id;
    idIn.addEventListener('change', () => {
      a.id = idIn.value.trim() || a.id;
      onChange();
      remount();
    });
    row.appendChild(labeled('id', idIn));

    const rIn = document.createElement('input');
    rIn.type = 'number';
    rIn.value = String(a.shape?.kind === 'circle' ? a.shape.r : 36);
    rIn.addEventListener('input', () => {
      a.shape = { kind: 'circle', r: Math.max(4, Number(rIn.value) || 36) };
      syncCanvas();
      onChange();
    });
    row.appendChild(labeled('radius', rIn));

    const rotIn = document.createElement('input');
    rotIn.type = 'number';
    rotIn.step = '0.01';
    rotIn.value = String(a.rotation ?? 0);
    rotIn.addEventListener('input', () => {
      a.rotation = Number(rotIn.value) || 0;
      syncCanvas();
      onChange();
    });
    row.appendChild(labeled('rotation (rad)', rotIn));

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'bo-btn bo-btn-sm bo-btn-danger';
    del.textContent = 'Del';
    del.addEventListener('click', () => {
      ref.anchors = (ref.anchors ?? []).filter((x) => x.id !== a.id);
      onChange();
      remount();
    });
    row.appendChild(del);

    list.appendChild(row);
  }
  panel.appendChild(list);
}

function labeled(label: string, input: HTMLElement): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'bo-field';
  const lab = document.createElement('label');
  lab.textContent = label;
  wrap.appendChild(lab);
  wrap.appendChild(input);
  return wrap;
}
