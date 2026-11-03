/**
 * Repeatable World 1 path simulation for visual debugging.
 *
 * Usage:
 *   npm run sim              # one full run + screenshots in tmp/sim/
 *   npm run sim -- --loops 3 # repeat 3 times
 *   npm run sim -- --headed  # show the browser
 *
 * Requires the Vite dev server (auto-starts if needed via playwright),
 * or pass --url http://127.0.0.1:5173
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const loops = Number(args.find((a, i) => args[i - 1] === '--loops') ?? 1);
const headed = args.includes('--headed');
const baseURL =
  args.find((a, i) => args[i - 1] === '--url') ?? 'http://127.0.0.1:5173';

const OUT = path.resolve('tmp/sim');
fs.mkdirSync(OUT, { recursive: true });

async function waitHarness(page) {
  await page.waitForFunction(() => typeof window.__world1 !== 'undefined', null, {
    timeout: 45_000,
  });
}

async function shot(page, name) {
  const file = path.join(OUT, name);
  await page.screenshot({ path: file, fullPage: true });
  console.log('  screenshot', file);
}

async function runOnce(page, loopIndex) {
  const tag = `L${loopIndex}`;
  console.log(`\n=== Sim loop ${loopIndex} ===`);
  await page.goto(`${baseURL}/?sim=${Date.now()}`);
  await waitHarness(page);
  await shot(page, `${tag}_01_start.png`);

  // Prefer real drag sim; fall back to forceAssemble if pointer sim flakes
  const assembled = await page.evaluate(async () => {
    const w = window.__world1;
    try {
      for (const id of ['part_battery', 'part_reflector', 'part_bulb', 'part_lens_cap']) {
        await w.dragPart(id, true);
      }
      return { mode: 'drag', pickups: Object.keys(w.getState().stage?.partPickupTimesMs ?? {}) };
    } catch (e) {
      await w.forceAssemble();
      return { mode: 'force', error: String(e) };
    }
  });
  console.log('  assemble=', assembled);
  await page.waitForFunction(
    () => window.__world1?.getState?.()?.flow === 'atFork',
    null,
    { timeout: 45_000 }
  );
  // Settle wait pose (no spin)
  await page.waitForTimeout(800);
  await shot(page, `${tag}_02_fork_wait.png`);

  await page.evaluate(() => window.__world1.peek('path_upper_bridge'));
  await page.waitForTimeout(1200);
  await shot(page, `${tag}_03_peek_a.png`);

  await page.evaluate(() => window.__world1.peek('path_lower_hollow'));
  await page.waitForTimeout(1200);
  await shot(page, `${tag}_04_peek_b.png`);

  await page.evaluate(() => window.__world1.commit('path_upper_bridge'));
  await page.waitForTimeout(1600);
  await shot(page, `${tag}_05_day_night_blend.png`);

  await page.waitForFunction(() => window.__world1.getState().flow === 'complete', null, {
    timeout: 20_000,
  });
  await page.waitForTimeout(400);
  await shot(page, `${tag}_06_results.png`);

  const state = await page.evaluate(() => window.__world1.getState());
  console.log('  flow=', state.flow);
  console.log('  pickups=', Object.keys(state.stage?.partPickupTimesMs ?? {}));
  console.log('  invalidDrops=', state.stage?.invalidDropCount);
  return state;
}

const browser = await chromium.launch({ headless: !headed });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

try {
  for (let i = 1; i <= loops; i++) {
    await runOnce(page, i);
  }
  console.log(`\nDone. Screenshots in ${OUT}`);
} catch (err) {
  console.error('Sim failed:', err);
  await shot(page, `FAIL_${Date.now()}.png`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
