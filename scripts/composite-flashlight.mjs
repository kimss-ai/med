/**
 * Composite existing part sprites into flashlight_shell holes to produce
 * flashlight_complete.png — the single source image for AssemblyKit cuts.
 */
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = 'public/assets/world1';
const SHELL = path.join(OUT_DIR, 'flashlight_shell.png');
const COMPLETE = path.join(OUT_DIR, 'flashlight_complete.png');

/** Hole centers in shell texture space (measured earlier). */
const HOLES = [
  { id: 'battery', x: 252, y: 482, part: 'part_battery_1.png', size: 78 },
  { id: 'reflector', x: 376, y: 482, part: 'part_reflector_1.png', size: 78 },
  { id: 'bulb', x: 499, y: 482, part: 'part_bulb_1.png', size: 74 },
  { id: 'lens_cap', x: 623, y: 482, part: 'part_lens_cap_1.png', size: 78 },
];

async function loadPartCircle(file, size) {
  const src = path.join(OUT_DIR, file);
  if (!fs.existsSync(src)) throw new Error(`Missing ${src}`);
  // Fit into a square, keep alpha
  const buf = await sharp(src)
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .png()
    .toBuffer();
  return buf;
}

async function main() {
  const shellMeta = await sharp(SHELL).metadata();
  const w = shellMeta.width ?? 1024;
  const h = shellMeta.height ?? 1024;

  const composites = [];
  for (const hole of HOLES) {
    const partBuf = await loadPartCircle(hole.part, hole.size);
    composites.push({
      input: partBuf,
      left: Math.round(hole.x - hole.size / 2),
      top: Math.round(hole.y - hole.size / 2),
    });
  }

  await sharp(SHELL)
    .composite(composites)
    .png()
    .toFile(COMPLETE);

  console.log('wrote', COMPLETE, `${w}x${h}`, 'holes', HOLES.map((h) => h.id).join(','));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
