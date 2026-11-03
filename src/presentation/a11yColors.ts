// src/presentation/a11yColors.ts
//
// WCAG contrast tokens for kid-facing HUD. Pure TS — no pixi imports.
// Target: WCAG 2.2 AA (>= 4.5:1 normal text, >= 3:1 large/UI).

export const A11yColors = {
  /** Cream parchment panel fill */
  panelFill: 0xfff6e8,
  /** Dark wood border */
  panelBorder: 0x3e2723,
  /** Primary body text on cream */
  textOnPanel: 0x1a1208,
  /** Secondary / muted text on cream */
  textMutedOnPanel: 0x4e342e,
  /** Accent title on cream */
  textAccentOnPanel: 0x0d47a1,
  /** Recommendation heading */
  textWarnOnPanel: 0x8a5a00,
  /** Peek button */
  btnPeekFill: 0x1565c0,
  btnPeekText: 0xffffff,
  /** Go button */
  btnGoFill: 0x2e7d32,
  btnGoText: 0xffffff,
  /** Status line on sky/scene */
  statusText: 0xffffff,
} as const;

export function luminance(hex: number): number {
  const r = ((hex >> 16) & 0xff) / 255;
  const g = ((hex >> 8) & 0xff) / 255;
  const b = (hex & 0xff) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio between two 0xRRGGBB colors */
export function contrastRatio(fg: number, bg: number): number {
  const L1 = luminance(fg);
  const L2 = luminance(bg);
  const lighter = Math.max(L1, L2);
  const darker = Math.min(L1, L2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function meetsWcagAa(fg: number, bg: number, largeText = false): boolean {
  return contrastRatio(fg, bg) >= (largeText ? 3 : 4.5);
}

export function toCssHex(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}
