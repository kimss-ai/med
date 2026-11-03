// src/presentation/Hud.ts
//
// Screen-fixed overlay: fork panel + results panel.
// Drawn with Graphics (not the ornate wood sprite) so text/buttons sit on a cream
// field with WCAG AA contrast. Also mirrors fork choices into #a11y-hud for
// screen readers / Playwright axe.
import { Container, Graphics, Text } from 'pixi.js';
import type { BranchConfig, NarrativeConfig } from '../schemas/WorldSchema';
import type { MedicalScoreOutput } from '../core/TelemetryEngine';
import { DESIGN_W, DESIGN_H } from './assets';
import { A11yColors, toCssHex } from './a11yColors';

const PAD = 28; // inner padding from panel edge

function makeButton(
  label: string,
  width: number,
  height: number,
  fill: number,
  textColor: number
): Container {
  const btn = new Container();
  btn.eventMode = 'static';
  btn.cursor = 'pointer';

  const bg = new Graphics();
  bg.roundRect(0, 0, width, height, 12).fill(fill);
  bg.roundRect(0, 0, width, height, 12).stroke({ width: 2, color: 0xffffff, alpha: 0.35 });
  btn.addChild(bg);

  const text = new Text({
    text: label,
    style: {
      fill: textColor,
      fontSize: 16,
      fontFamily: 'system-ui, sans-serif',
      fontWeight: '800',
    },
  });
  text.anchor.set(0.5);
  text.x = width / 2;
  text.y = height / 2;
  btn.addChild(text);

  btn.on('pointerover', () => btn.scale.set(1.05));
  btn.on('pointerout', () => btn.scale.set(1));
  return btn;
}

function ensureA11yRoot(): HTMLElement {
  let el = document.getElementById('a11y-hud');
  if (!el) {
    el = document.createElement('div');
    el.id = 'a11y-hud';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', 'Game choices');
    // Visually hidden but available to screen readers + Playwright axe.
    // Do NOT use display:none / visibility:hidden (axe ignores those).
    el.style.cssText = [
      'position:absolute',
      'width:1px',
      'height:1px',
      'padding:0',
      'margin:-1px',
      'overflow:hidden',
      'clip:rect(0,0,0,0)',
      'white-space:nowrap',
      'border:0',
      'pointer-events:none',
      'font-family:system-ui,sans-serif',
    ].join(';');
    document.body.appendChild(el);
  }
  return el;
}

function applyTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? `{${key}}`);
}

export class Hud {
  public readonly root = new Container();
  private forkPanel = new Container();
  private resultsPanel = new Container();
  private statusText: Text;
  private a11yRoot: HTMLElement;
  private narrative: NarrativeConfig;

  constructor(
    narrative: NarrativeConfig,
    _panelTex?: unknown,
    _blueBtn?: unknown,
    _greenBtn?: unknown
  ) {
    this.narrative = narrative;
    // Texture args kept for call-site compatibility; panel is Graphics for a11y.
    this.root.eventMode = 'passive';
    this.a11yRoot = ensureA11yRoot();

    this.statusText = new Text({
      text: narrative.introStatus,
      style: {
        fill: A11yColors.statusText,
        fontSize: 17,
        fontFamily: 'system-ui, sans-serif',
        fontWeight: '700',
        wordWrap: true,
        wordWrapWidth: DESIGN_W - 48,
        dropShadow: {
          color: 0x000000,
          blur: 4,
          distance: 2,
          alpha: 0.7,
        },
      },
    });
    this.statusText.x = 24;
    this.statusText.y = 18;
    this.statusText.eventMode = 'none';
    this.root.addChild(this.statusText);

    this.forkPanel.visible = false;
    this.resultsPanel.visible = false;
    this.root.addChild(this.forkPanel);
    this.root.addChild(this.resultsPanel);
  }

  public setStatus(message: string): void {
    this.statusText.text = message;
    this.a11yRoot.setAttribute('aria-live', 'polite');
    const live = this.a11yRoot.querySelector('[data-status]') as HTMLElement | null;
    if (live) live.textContent = message;
  }

  private drawPanel(w: number, h: number): Graphics {
    const g = new Graphics();
    // Soft outer shadow
    g.roundRect(4, 6, w, h, 18).fill({ color: 0x000000, alpha: 0.22 });
    // Cream face
    g.roundRect(0, 0, w, h, 18).fill(A11yColors.panelFill);
    // Dark border for definition
    g.roundRect(0, 0, w, h, 18).stroke({ width: 3, color: A11yColors.panelBorder });
    // Inner accent line
    g.roundRect(8, 8, w - 16, h - 16, 12).stroke({
      width: 2,
      color: A11yColors.panelBorder,
      alpha: 0.25,
    });
    return g;
  }

  public showForkPanel(
    branches: BranchConfig[],
    onPeek: (pathId: string) => void,
    onCommit: (pathId: string) => void
  ): void {
    this.forkPanel.removeChildren();
    this.forkPanel.visible = true;

    const n = this.narrative;
    const btnW = 110;
    const btnH = 44;
    const rowH = 56;
    const panelW = 580;
    const panelH = PAD * 2 + 40 + branches.length * rowH;
    const panelX = (DESIGN_W - panelW) / 2;
    const panelY = DESIGN_H - panelH - 28;

    const bg = this.drawPanel(panelW, panelH);
    bg.x = panelX;
    bg.y = panelY;
    this.forkPanel.addChild(bg);

    const title = new Text({
      text: n.forkPanelTitle,
      style: {
        fill: A11yColors.textOnPanel,
        fontSize: 18,
        fontFamily: 'system-ui, sans-serif',
        fontWeight: '800',
      },
    });
    title.x = panelX + PAD;
    title.y = panelY + PAD;
    this.forkPanel.addChild(title);

    // HTML a11y mirror (axe + screen readers)
    this.a11yRoot.innerHTML = '';
    const status = document.createElement('p');
    status.dataset.status = '1';
    status.style.cssText = 'position:absolute;left:-9999px;';
    status.textContent = n.forkPanelTitle;
    this.a11yRoot.appendChild(status);

    const mirror = document.createElement('div');
    mirror.style.cssText = [
      `background:${toCssHex(A11yColors.panelFill)}`,
      `color:${toCssHex(A11yColors.textOnPanel)}`,
      `border:3px solid ${toCssHex(A11yColors.panelBorder)}`,
      'padding:16px 20px',
    ].join(';');
    mirror.innerHTML = `<h2 style="margin:0 0 12px;font-size:18px;">${n.forkPanelTitle}</h2>`;
    this.a11yRoot.appendChild(mirror);

    branches.forEach((branch, i) => {
      const rowY = panelY + PAD + 40 + i * rowH;

      const name = new Text({
        text: branch.label,
        style: {
          fill: A11yColors.textOnPanel,
          fontSize: 16,
          fontFamily: 'system-ui, sans-serif',
          fontWeight: '700',
        },
      });
      name.x = panelX + PAD;
      name.y = rowY + (btnH - 16) / 2;
      this.forkPanel.addChild(name);

      const peek = makeButton(n.peekButton, btnW, btnH, A11yColors.btnPeekFill, A11yColors.btnPeekText);
      peek.x = panelX + panelW - PAD - btnW * 2 - 12;
      peek.y = rowY;
      peek.on('pointertap', () => onPeek(branch.id));
      this.forkPanel.addChild(peek);

      const go = makeButton(n.goButton, btnW, btnH, A11yColors.btnGoFill, A11yColors.btnGoText);
      go.x = panelX + panelW - PAD - btnW;
      go.y = rowY;
      go.on('pointertap', () => onCommit(branch.id));
      this.forkPanel.addChild(go);

      const row = document.createElement('div');
      row.style.cssText =
        'display:flex;align-items:center;justify-content:space-between;gap:12px;margin:10px 0;';
      const label = document.createElement('span');
      label.textContent = branch.label;
      label.style.fontWeight = '700';
      row.appendChild(label);

      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;gap:8px;';

      const peekBtn = document.createElement('button');
      peekBtn.type = 'button';
      peekBtn.textContent = n.peekButton;
      peekBtn.style.cssText = `background:${toCssHex(A11yColors.btnPeekFill)};color:#fff;border:0;border-radius:12px;padding:10px 18px;font-weight:800;cursor:pointer;`;
      peekBtn.addEventListener('click', () => onPeek(branch.id));
      actions.appendChild(peekBtn);

      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.textContent = n.goButton;
      goBtn.style.cssText = `background:${toCssHex(A11yColors.btnGoFill)};color:#fff;border:0;border-radius:12px;padding:10px 18px;font-weight:800;cursor:pointer;`;
      goBtn.addEventListener('click', () => onCommit(branch.id));
      actions.appendChild(goBtn);

      row.appendChild(actions);
      mirror.appendChild(row);
    });
  }

  public hideForkPanel(): void {
    this.forkPanel.visible = false;
    this.forkPanel.removeChildren();
    // Keep a11y mirror until results, but disable buttons
    this.a11yRoot.querySelectorAll('button').forEach((b) => {
      (b as HTMLButtonElement).disabled = true;
    });
  }

  public showResults(score: MedicalScoreOutput, selectedPathId: string | null): void {
    this.resultsPanel.removeChildren();
    this.resultsPanel.visible = true;
    this.hideForkPanel();

    const n = this.narrative;
    const panelW = 560;
    const panelH = 360;
    const panelX = (DESIGN_W - panelW) / 2;
    const panelY = (DESIGN_H - panelH) / 2;

    const bg = this.drawPanel(panelW, panelH);
    bg.x = panelX;
    bg.y = panelY;
    this.resultsPanel.addChild(bg);

    const title = new Text({
      text: n.resultsTitle,
      style: {
        fill: A11yColors.textAccentOnPanel,
        fontSize: 22,
        fontFamily: 'system-ui, sans-serif',
        fontWeight: '800',
      },
    });
    title.x = panelX + PAD;
    title.y = panelY + PAD;
    this.resultsPanel.addChild(title);

    const lines = [
      `${n.resultLabels.total}: ${score.totalScore}`,
      `${n.resultLabels.impulsivity}: ${score.impulsivityIndex}`,
      `${n.resultLabels.processingSpeed}: ${score.processingSpeedScore}`,
      `${n.resultLabels.scaffolding}: ${score.scaffoldingDependency}`,
      `${n.resultLabels.pathChosen}: ${selectedPathId ?? '—'}`,
    ];

    lines.forEach((line, i) => {
      const t = new Text({
        text: line,
        style: {
          fill: A11yColors.textOnPanel,
          fontSize: 16,
          fontFamily: 'system-ui, sans-serif',
          fontWeight: '700',
        },
      });
      t.x = panelX + PAD;
      t.y = panelY + PAD + 44 + i * 28;
      this.resultsPanel.addChild(t);
    });

    const recTitle = new Text({
      text: n.recommendationsTitle,
      style: {
        fill: A11yColors.textWarnOnPanel,
        fontSize: 15,
        fontFamily: 'system-ui, sans-serif',
        fontWeight: '800',
      },
    });
    recTitle.x = panelX + PAD;
    recTitle.y = panelY + panelH - 100;
    this.resultsPanel.addChild(recTitle);

    const recs =
      score.recommendations.length > 0 ? score.recommendations : [n.defaultRecommendation];

    recs.forEach((rec, i) => {
      const t = new Text({
        text: `• ${rec}`,
        style: {
          fill: A11yColors.textMutedOnPanel,
          fontSize: 13,
          fontFamily: 'system-ui, sans-serif',
          wordWrap: true,
          wordWrapWidth: panelW - PAD * 2,
        },
      });
      t.x = panelX + PAD;
      t.y = panelY + panelH - 76 + i * 22;
      this.resultsPanel.addChild(t);
    });

    // HTML results for axe / screen readers
    this.a11yRoot.innerHTML = `
      <div role="dialog" aria-labelledby="a11y-results-title"
        style="max-width:560px;margin:24px auto;background:${toCssHex(A11yColors.panelFill)};color:${toCssHex(A11yColors.textOnPanel)};border:3px solid ${toCssHex(A11yColors.panelBorder)};border-radius:18px;padding:20px 24px;">
        <h2 id="a11y-results-title" style="margin:0 0 12px;color:${toCssHex(A11yColors.textAccentOnPanel)};">${n.resultsTitle}</h2>
        <ul style="margin:0;padding-left:18px;font-weight:700;line-height:1.7;">
          <li>${n.resultLabels.total}: ${score.totalScore}</li>
          <li>${n.resultLabels.impulsivity}: ${score.impulsivityIndex}</li>
          <li>${n.resultLabels.processingSpeed}: ${score.processingSpeedScore}</li>
          <li>${n.resultLabels.scaffolding}: ${score.scaffoldingDependency}</li>
          <li>${n.resultLabels.pathChosen}: ${selectedPathId ?? '—'}</li>
        </ul>
        <h3 style="margin:16px 0 8px;color:${toCssHex(A11yColors.textWarnOnPanel)};">${n.recommendationsTitle}</h3>
        <ul style="margin:0;padding-left:18px;color:${toCssHex(A11yColors.textMutedOnPanel)};">
          ${recs.map((r) => `<li>${r}</li>`).join('')}
        </ul>
      </div>`;
  }

  public formatPeekingStatus(branchLabel: string): string {
    return applyTemplate(this.narrative.peekingStatusTemplate, { label: branchLabel });
  }
}
