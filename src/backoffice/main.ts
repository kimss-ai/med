import type { WorldConfig } from '../schemas/WorldSchema';
import { getWorld, listWorlds, saveWorld, type WorldListItem } from './api';
import { renderNarrative } from './sections/narrative';
import { renderLayout } from './sections/layout';
import { renderScoring } from './sections/scoring';
import { renderArt } from './sections/art';
import { renderAnchors, setAnchorsArtKey } from './sections/anchors';
import { renderRaw } from './sections/raw';

type TabId = 'narrative' | 'layout' | 'scoring' | 'art' | 'anchors' | 'raw';

const state = {
  worlds: [] as WorldListItem[],
  activeFileId: '' as string,
  cfg: null as WorldConfig | null,
  dirty: false,
  activeTab: 'narrative' as TabId,
};

const el = {
  select: document.getElementById('bo-world-select') as HTMLSelectElement,
  dirty: document.getElementById('bo-dirty') as HTMLElement,
  issues: document.getElementById('bo-issues') as HTMLElement,
  save: document.getElementById('bo-save') as HTMLButtonElement,
  revert: document.getElementById('bo-revert') as HTMLButtonElement,
  reloadPreview: document.getElementById('bo-reload-preview') as HTMLButtonElement,
  frame: document.getElementById('bo-preview-frame') as HTMLIFrameElement,
  panels: {
    narrative: document.getElementById('panel-narrative') as HTMLElement,
    layout: document.getElementById('panel-layout') as HTMLElement,
    scoring: document.getElementById('panel-scoring') as HTMLElement,
    art: document.getElementById('panel-art') as HTMLElement,
    anchors: document.getElementById('panel-anchors') as HTMLElement,
    raw: document.getElementById('panel-raw') as HTMLElement,
  },
};

function setDirty(dirty: boolean): void {
  state.dirty = dirty;
  el.dirty.hidden = !dirty;
}

function clearIssues(): void {
  el.issues.hidden = true;
  el.issues.textContent = '';
}

function showIssues(lines: string[]): void {
  el.issues.hidden = false;
  el.issues.textContent = lines.join('\n');
}

function markChanged(): void {
  setDirty(true);
  clearIssues();
}

function refreshPreview(): void {
  if (!state.cfg) return;
  const worldId = state.cfg.worldId;
  el.frame.src = `/?world=${encodeURIComponent(worldId)}&bo=${Date.now()}`;
}

function remountActivePanel(): void {
  if (!state.cfg) return;
  const cfg = state.cfg;
  const onChange = markChanged;
  switch (state.activeTab) {
    case 'narrative':
      renderNarrative(el.panels.narrative, cfg, onChange);
      break;
    case 'layout':
      renderLayout(el.panels.layout, cfg, onChange, remountActivePanel);
      break;
    case 'scoring':
      renderScoring(el.panels.scoring, cfg, onChange);
      break;
    case 'art':
      renderArt(el.panels.art, cfg, state.activeFileId, onChange, remountActivePanel);
      break;
    case 'anchors':
      renderAnchors(el.panels.anchors, cfg, onChange, remountActivePanel);
      break;
    case 'raw':
      renderRaw(el.panels.raw, cfg, onChange);
      break;
  }
}

function remountAllPanels(): void {
  if (!state.cfg) return;
  const cfg = state.cfg;
  const onChange = markChanged;
  renderNarrative(el.panels.narrative, cfg, onChange);
  renderLayout(el.panels.layout, cfg, onChange, remountActivePanel);
  renderScoring(el.panels.scoring, cfg, onChange);
  renderArt(el.panels.art, cfg, state.activeFileId, onChange, remountActivePanel);
  renderAnchors(el.panels.anchors, cfg, onChange, remountActivePanel);
  renderRaw(el.panels.raw, cfg, onChange);
}

/** Deep-link helper used by Art/Layout tabs */
export function openAnchorsTab(artKey: string): void {
  setAnchorsArtKey(artKey);
  setTab('anchors');
}

function setTab(tab: TabId): void {
  state.activeTab = tab;
  document.querySelectorAll('.bo-tab').forEach((btn) => {
    btn.classList.toggle('active', (btn as HTMLElement).dataset.tab === tab);
  });
  (Object.keys(el.panels) as TabId[]).forEach((id) => {
    const panel = el.panels[id];
    const active = id === tab;
    panel.hidden = !active;
    panel.classList.toggle('active', active);
  });
  remountActivePanel();
}

async function loadWorld(fileId: string): Promise<void> {
  const cfg = await getWorld(fileId);
  state.activeFileId = fileId;
  state.cfg = structuredClone(cfg);
  setDirty(false);
  clearIssues();
  remountAllPanels();
  refreshPreview();
}

async function init(): Promise<void> {
  state.worlds = await listWorlds();
  el.select.innerHTML = '';
  for (const w of state.worlds) {
    const opt = document.createElement('option');
    opt.value = w.fileId;
    opt.textContent = `${w.worldId} (${w.fileId})`;
    el.select.appendChild(opt);
  }
  if (state.worlds.length === 0) {
    showIssues(['No worlds found under src/worlds/*.world.json']);
    return;
  }
  el.select.value = state.worlds[0]!.fileId;
  await loadWorld(el.select.value);

  el.select.addEventListener('change', async () => {
    if (state.dirty && !confirm('Discard unsaved changes?')) {
      el.select.value = state.activeFileId;
      return;
    }
    await loadWorld(el.select.value);
  });

  document.querySelectorAll('.bo-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = (btn as HTMLElement).dataset.tab as TabId;
      setTab(tab);
    });
  });

  el.revert.addEventListener('click', async () => {
    if (state.dirty && !confirm('Discard unsaved changes?')) return;
    await loadWorld(state.activeFileId);
  });

  el.save.addEventListener('click', async () => {
    if (!state.cfg) return;
    clearIssues();
    el.save.disabled = true;
    try {
      const result = await saveWorld(state.activeFileId, state.cfg);
      if (!result.ok) {
        const lines = result.issues.map((i) => `${i.path}: ${i.message}`);
        if (lines.length === 0 && result.error) lines.push(result.error);
        showIssues(lines.length ? lines : ['Save failed']);
        return;
      }
      // Re-fetch to pick up any server-side normalization / asset bumps
      await loadWorld(result.fileId || state.activeFileId);
      setDirty(false);
      refreshPreview();
    } catch (err) {
      showIssues([String(err)]);
    } finally {
      el.save.disabled = false;
    }
  });

  el.reloadPreview.addEventListener('click', () => refreshPreview());
}

init().catch((err) => {
  console.error(err);
  showIssues([String(err)]);
});
