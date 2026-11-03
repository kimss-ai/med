import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

declare global {
  interface Window {
    __world1?: {
      getState: () => { flow: string };
      forceAssemble: () => Promise<void>;
      peek: (pathId: string) => void;
      commit: (pathId: string) => void;
    };
  }
}

async function waitForHarness(page: import('@playwright/test').Page) {
  await page.waitForFunction(() => typeof window.__world1 !== 'undefined', null, {
    timeout: 45_000,
  });
}

async function revealA11yMirror(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    const el = document.getElementById('a11y-hud');
    if (!el) return;
    el.style.cssText = [
      'position:fixed',
      'left:12px',
      'right:12px',
      'bottom:12px',
      'width:auto',
      'height:auto',
      'margin:0',
      'padding:0',
      'overflow:visible',
      'clip:auto',
      'z-index:30',
      'pointer-events:auto',
      'font-family:system-ui,sans-serif',
    ].join(';');
  });
}

async function goToFork(page: import('@playwright/test').Page) {
  await page.evaluate(async () => {
    await window.__world1!.forceAssemble();
  });
  await page.waitForFunction(() => window.__world1?.getState().flow === 'atFork', null, {
    timeout: 45_000,
  });
  await revealA11yMirror(page);
}

test.describe('World 1 accessibility', () => {
  test('fork panel HTML mirror has no serious axe violations', async ({ page }) => {
    await page.goto('/?e2e=a11y-fork');
    await waitForHarness(page);
    await goToFork(page);

    await expect(page.locator('#a11y-hud button', { hasText: 'Peek' }).first()).toBeVisible();
    await expect(page.locator('#a11y-hud button', { hasText: 'Go!' }).first()).toBeVisible();

    const results = await new AxeBuilder({ page })
      .include('#a11y-hud')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();

    const serious = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(
      serious,
      serious.map((v) => `${v.id}: ${v.help}`).join('\n')
    ).toEqual([]);
  });

  test('results panel HTML mirror has no serious axe violations', async ({ page }) => {
    await page.goto('/?e2e=a11y-results');
    await waitForHarness(page);
    await goToFork(page);

    await page.evaluate(async () => {
      const w = window.__world1!;
      w.peek('path_upper_bridge');
      await new Promise((r) => setTimeout(r, 400));
      w.peek('path_lower_hollow');
      await new Promise((r) => setTimeout(r, 400));
      w.commit('path_upper_bridge');
    });

    await page.waitForFunction(() => window.__world1?.getState().flow === 'complete', null, {
      timeout: 30_000,
    });
    await revealA11yMirror(page);
    await expect(page.locator('#a11y-results-title')).toBeVisible();

    const results = await new AxeBuilder({ page })
      .include('#a11y-hud')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();

    const serious = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(
      serious,
      serious.map((v) => `${v.id}: ${v.help}`).join('\n')
    ).toEqual([]);
  });
});
