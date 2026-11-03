/**
 * Shared chroma-key + strip slicing helpers for asset processing.
 * Used by scripts/process-assets.mjs and the Vite backoffice plugin.
 */
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

export function isKeyColor(r, g, b) {
  // Magenta key
  const magenta = Math.min(r, b) - g > 55 && r > 120 && b > 120 && g < 180;
  // Neon green key
  const green = g > 160 && g - r > 50 && g - b > 50;
  // Checkerboard gray (AI faux-transparency)
  const checker =
    Math.abs(r - g) < 12 &&
    Math.abs(g - b) < 12 &&
    ((r > 180 && r < 245) || (r > 140 && r < 175));
  return magenta || green || checker;
}

/**
 * @param {Buffer|string} input - file path or image buffer
 * @param {string} outputPath
 */
export async function chromaKey(input, outputPath) {
  const { data, info } = await sharp(input)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let i = 0; i < data.length; i += 4) {
    if (isKeyColor(data[i], data[i + 1], data[i + 2])) {
      data[i + 3] = 0;
    }
  }

  // Feather: kill near-transparent fringe pixels with leftover key tint
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if ((r > 200 && b > 180 && g < 160) || (g > 220 && r < 120 && b < 120)) {
      data[i + 3] = 0;
    }
  }

  await sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toFile(outputPath);
}

/**
 * @param {Buffer|string} input
 * @param {string} outputPath
 */
export async function copyOpaque(input, outputPath) {
  await sharp(input).png().toFile(outputPath);
}

/**
 * Slice a horizontal strip into numbered frames, chroma-keying each.
 * @param {Buffer|string} input
 * @param {string} outDir
 * @param {string} baseName - e.g. "part_battery" writes baseName_0.png …
 * @param {number} frames
 */
export async function sliceStrip(input, outDir, baseName, frames) {
  const meta = await sharp(input).metadata();
  const fw = Math.floor(meta.width / frames);
  const h = meta.height;
  for (let i = 0; i < frames; i++) {
    const tmp = path.join(outDir, `${baseName}_f${i}_tmp.png`);
    const out = path.join(outDir, `${baseName}_${i}.png`);
    await sharp(input)
      .extract({ left: i * fw, top: 0, width: fw, height: h })
      .png()
      .toFile(tmp);
    await chromaKey(tmp, out);
    fs.unlinkSync(tmp);
  }
}
