/**
 * Chroma-key neon-green/magenta backgrounds and normalize assets into public/assets/world1/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromaKey, copyOpaque, sliceStrip } from './lib/chroma.mjs';

const SRC = 'C:/Users/User/.cursor/projects/c-projects-med/assets';
const OUT = 'C:/projects/med/public/assets/world1';
fs.mkdirSync(OUT, { recursive: true });

const opaque = ['sky_day', 'sky_night', 'trees_mid_day', 'ground_tile'];
for (const name of opaque) {
  await copyOpaque(path.join(SRC, `${name}.jpg`), path.join(OUT, `${name}.png`));
  console.log('opaque', name);
}

// Hills: prefer regenerated png, else jpg; chroma checkerboard
const hillsSrc = fs.existsSync(path.join(SRC, 'hills_far.png'))
  ? path.join(SRC, 'hills_far.png')
  : path.join(SRC, 'hills_far.jpg');
await chromaKey(hillsSrc, path.join(OUT, 'hills_far.png'));
console.log('hills');

const keyed = [
  'rock_mossy',
  'tree_hollow',
  'branch_low',
  'bush',
  'fork_signpost',
  'night_stump_owl',
  'flashlight_shell',
  'beam_cone',
  'ui_button_blue',
  'ui_button_green',
  'workbench_stump',
  'shadow_soft',
];
for (const name of keyed) {
  const src = fs.existsSync(path.join(SRC, `${name}.png`))
    ? path.join(SRC, `${name}.png`)
    : path.join(SRC, `${name}.jpg`);
  await chromaKey(src, path.join(OUT, `${name}.png`));
  console.log('keyed', name);
}

// UI panel: regenerated with green key if present
const panelSrc = fs.existsSync(path.join(SRC, 'ui_panel_9slice.png'))
  ? path.join(SRC, 'ui_panel_9slice.png')
  : path.join(SRC, 'ui_panel_9slice.jpg');
await chromaKey(panelSrc, path.join(OUT, 'ui_panel_9slice.png'));

// Character: prefer single idle; walk/look strips
const idleSrc = fs.existsSync(path.join(SRC, 'char_idle_single.jpg'))
  ? path.join(SRC, 'char_idle_single.jpg')
  : fs.existsSync(path.join(SRC, 'char_idle_single.png'))
    ? path.join(SRC, 'char_idle_single.png')
    : path.join(SRC, 'char_idle_sheet.jpg');
await chromaKey(idleSrc, path.join(OUT, 'char_idle_0.png'));
// Walk: duplicate idle into 5 frames (generator walk sheets are unreliable collages).
// Soft scale pulse in CharacterSprite provides motion; frames stay consistent.
for (let i = 0; i < 5; i++) {
  fs.copyFileSync(path.join(OUT, 'char_idle_0.png'), path.join(OUT, `char_walk_${i}.png`));
}
await sliceStrip(path.join(SRC, 'char_look_sheet.jpg'), OUT, 'char_look', 2);
console.log('character');

for (const part of ['battery', 'reflector', 'bulb', 'lens_cap']) {
  const src = path.join(SRC, `part_${part}_sheet.jpg`);
  await chromaKey(src, path.join(OUT, `part_${part}_0.png`));
  await sliceStrip(src, OUT, `part_${part}`, 3);
  console.log('part', part);
}

console.log('Done');
