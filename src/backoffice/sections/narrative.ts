import type { NarrativeConfig, WorldConfig } from '../../schemas/WorldSchema';

type OnChange = () => void;

function field(
  root: HTMLElement,
  label: string,
  value: string,
  onInput: (v: string) => void,
  multiline = false
): void {
  const wrap = document.createElement('div');
  wrap.className = 'bo-field';
  const lab = document.createElement('label');
  lab.textContent = label;
  wrap.appendChild(lab);
  if (multiline) {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.addEventListener('input', () => onInput(ta.value));
    wrap.appendChild(ta);
  } else {
    const input = document.createElement('input');
    input.type = 'text';
    input.value = value;
    input.addEventListener('input', () => onInput(input.value));
    wrap.appendChild(input);
  }
  root.appendChild(wrap);
}

export function renderNarrative(panel: HTMLElement, cfg: WorldConfig, onChange: OnChange): void {
  panel.innerHTML = '';
  const h = document.createElement('h2');
  h.textContent = 'Narrative';
  panel.appendChild(h);

  const n = cfg.narrative;

  const bind = <K extends keyof NarrativeConfig>(key: K, label: string, multiline = false) => {
    const val = n[key];
    if (typeof val === 'string') {
      field(panel, label, val, (v) => {
        (n as unknown as Record<string, unknown>)[key] = v;
        onChange();
      }, multiline);
    }
  };

  bind('loadingText', 'Loading text');
  bind('introStatus', 'Intro status', true);
  bind('assembledStatus', 'Assembled status', true);
  bind('forkArrivalStatus', 'Fork arrival status');
  bind('forkPanelTitle', 'Fork panel title');
  bind('peekButton', 'Peek button');
  bind('goButton', 'Go button');
  bind('peekingStatusTemplate', 'Peeking status template ({label})');
  bind('walkingToNightStatus', 'Walking to night status');
  bind('completeStatus', 'Complete status');
  bind('resultsTitle', 'Results title');
  bind('recommendationsTitle', 'Recommendations title');
  bind('defaultRecommendation', 'Default recommendation', true);
  bind('nightClearingLabel', 'Night clearing label');

  const h3 = document.createElement('h3');
  h3.textContent = 'Hints';
  panel.appendChild(h3);
  field(panel, 'Tier 1', n.hints.tier1, (v) => {
    n.hints.tier1 = v;
    onChange();
  }, true);
  field(panel, 'Tier 2', n.hints.tier2, (v) => {
    n.hints.tier2 = v;
    onChange();
  }, true);
  field(panel, 'Tier 3', n.hints.tier3, (v) => {
    n.hints.tier3 = v;
    onChange();
  }, true);

  const h3b = document.createElement('h3');
  h3b.textContent = 'Result labels';
  panel.appendChild(h3b);
  const labels = n.resultLabels;
  (['total', 'impulsivity', 'processingSpeed', 'scaffolding', 'pathChosen'] as const).forEach(
    (key) => {
      field(panel, key, labels[key], (v) => {
        labels[key] = v;
        onChange();
      });
    }
  );
}
