import type { WorldConfig } from '../../schemas/WorldSchema';

type OnChange = () => void;

function numField(
  parent: HTMLElement,
  label: string,
  value: number,
  onInput: (v: number) => void,
  step = 'any'
): void {
  const wrap = document.createElement('div');
  wrap.className = 'bo-field';
  const lab = document.createElement('label');
  lab.textContent = label;
  wrap.appendChild(lab);
  const input = document.createElement('input');
  input.type = 'number';
  input.step = step;
  input.value = String(value);
  input.addEventListener('input', () => onInput(Number(input.value)));
  wrap.appendChild(input);
  parent.appendChild(wrap);
}

function textField(
  parent: HTMLElement,
  label: string,
  value: string,
  onInput: (v: string) => void
): void {
  const wrap = document.createElement('div');
  wrap.className = 'bo-field';
  const lab = document.createElement('label');
  lab.textContent = label;
  wrap.appendChild(lab);
  const ta = document.createElement('textarea');
  ta.value = value;
  ta.addEventListener('input', () => onInput(ta.value));
  wrap.appendChild(ta);
  parent.appendChild(wrap);
}

export function renderScoring(panel: HTMLElement, cfg: WorldConfig, onChange: OnChange): void {
  panel.innerHTML = '';
  const h = document.createElement('h2');
  h.textContent = 'Scoring';
  panel.appendChild(h);

  const s = cfg.scoring;

  const sumEl = document.createElement('div');
  sumEl.className = 'bo-weight-sum';
  const updateSum = () => {
    const sum = s.weights.impulsivity + s.weights.processingSpeed + s.weights.scaffolding;
    sumEl.textContent = `Weights sum: ${sum.toFixed(4)} (must be 1)`;
    sumEl.classList.toggle('ok', Math.abs(sum - 1) <= 1e-6);
    sumEl.classList.toggle('bad', Math.abs(sum - 1) > 1e-6);
  };
  updateSum();
  panel.appendChild(sumEl);

  const h3w = document.createElement('h3');
  h3w.textContent = 'Weights';
  panel.appendChild(h3w);
  const wg = document.createElement('div');
  wg.className = 'bo-grid-3';
  panel.appendChild(wg);
  numField(wg, 'Impulsivity', s.weights.impulsivity, (v) => {
    s.weights.impulsivity = v;
    updateSum();
    onChange();
  }, '0.01');
  numField(wg, 'Processing speed', s.weights.processingSpeed, (v) => {
    s.weights.processingSpeed = v;
    updateSum();
    onChange();
  }, '0.01');
  numField(wg, 'Scaffolding', s.weights.scaffolding, (v) => {
    s.weights.scaffolding = v;
    updateSum();
    onChange();
  }, '0.01');

  const h3e = document.createElement('h3');
  h3e.textContent = 'Exploration base scores';
  panel.appendChild(h3e);
  const eg = document.createElement('div');
  eg.className = 'bo-grid-3';
  panel.appendChild(eg);
  numField(eg, 'Both paths', s.exploration.both, (v) => {
    s.exploration.both = v;
    onChange();
  });
  numField(eg, 'One path', s.exploration.one, (v) => {
    s.exploration.one = v;
    onChange();
  });
  numField(eg, 'None', s.exploration.none, (v) => {
    s.exploration.none = v;
    onChange();
  });

  const h3p = document.createElement('h3');
  h3p.textContent = 'Invalid drop penalties';
  panel.appendChild(h3p);
  const pg = document.createElement('div');
  pg.className = 'bo-grid-2';
  panel.appendChild(pg);
  numField(pg, 'Per drop', s.invalidDropPenaltyPer, (v) => {
    s.invalidDropPenaltyPer = v;
    onChange();
  });
  numField(pg, 'Max penalty', s.invalidDropPenaltyMax, (v) => {
    s.invalidDropPenaltyMax = v;
    onChange();
  });

  const h3s = document.createElement('h3');
  h3s.textContent = 'Speed curve';
  panel.appendChild(h3s);
  const sg = document.createElement('div');
  sg.className = 'bo-grid-3';
  panel.appendChild(sg);
  numField(sg, 'Target seconds', s.speed.targetSeconds, (v) => {
    s.speed.targetSeconds = v;
    onChange();
  });
  numField(sg, 'Penalty / sec', s.speed.penaltyPerSecond, (v) => {
    s.speed.penaltyPerSecond = v;
    onChange();
  });
  numField(sg, 'Floor', s.speed.floor, (v) => {
    s.speed.floor = v;
    onChange();
  });

  const h3h = document.createElement('h3');
  h3h.textContent = 'Hint penalties (subtracted from 100)';
  panel.appendChild(h3h);
  const hg = document.createElement('div');
  hg.className = 'bo-grid-2';
  panel.appendChild(hg);
  ([0, 1, 2, 3] as const).forEach((tier) => {
    numField(hg, `Tier ${tier}`, s.hintPenalties[tier], (v) => {
      s.hintPenalties[tier] = v;
      onChange();
    });
  });

  const h3r = document.createElement('h3');
  h3r.textContent = 'Recommendations';
  panel.appendChild(h3r);
  textField(panel, 'Inspect none text', s.recommendations.inspectNone, (v) => {
    s.recommendations.inspectNone = v;
    onChange();
  });
  numField(panel, 'Invalid drops threshold', s.recommendations.invalidDrops.threshold, (v) => {
    s.recommendations.invalidDrops.threshold = v;
    onChange();
  });
  textField(panel, 'Invalid drops text', s.recommendations.invalidDrops.text, (v) => {
    s.recommendations.invalidDrops.text = v;
    onChange();
  });
  numField(panel, 'Hint tier min', s.recommendations.hintTier.minTier, (v) => {
    s.recommendations.hintTier.minTier = v;
    onChange();
  });
  textField(panel, 'Hint tier text', s.recommendations.hintTier.text, (v) => {
    s.recommendations.hintTier.text = v;
    onChange();
  });
}
