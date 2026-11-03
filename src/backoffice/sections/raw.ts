import type { WorldConfig } from '../../schemas/WorldSchema';

type OnChange = () => void;

export function renderRaw(panel: HTMLElement, cfg: WorldConfig, onChange: OnChange): void {
  panel.innerHTML = '';
  const h = document.createElement('h2');
  h.textContent = 'Raw JSON';
  panel.appendChild(h);

  const note = document.createElement('p');
  note.style.cssText = 'color:var(--muted);font-size:13px;';
  note.textContent =
    'Escape hatch. Edits here replace the in-memory config on blur (must be valid JSON). Save still validates with zod.';
  panel.appendChild(note);

  const ta = document.createElement('textarea');
  ta.value = JSON.stringify(cfg, null, 2);
  ta.addEventListener('change', () => {
    try {
      const parsed = JSON.parse(ta.value) as WorldConfig;
      // Mutate in place so other panels see the same object after remount
      for (const key of Object.keys(cfg) as Array<keyof WorldConfig>) {
        delete (cfg as unknown as Record<string, unknown>)[key as string];
      }
      Object.assign(cfg, parsed);
      onChange();
    } catch (err) {
      alert(`Invalid JSON: ${err}`);
      ta.value = JSON.stringify(cfg, null, 2);
    }
  });
  const wrap = document.createElement('div');
  wrap.className = 'bo-raw';
  wrap.appendChild(ta);
  panel.appendChild(wrap);
}
