import { describe, expect, it } from 'vitest';
import { A11yColors, contrastRatio, meetsWcagAa } from './a11yColors';

describe('A11yColors WCAG AA', () => {
  it('body text on cream panel >= 4.5:1', () => {
    expect(meetsWcagAa(A11yColors.textOnPanel, A11yColors.panelFill)).toBe(true);
    expect(contrastRatio(A11yColors.textOnPanel, A11yColors.panelFill)).toBeGreaterThanOrEqual(4.5);
  });

  it('muted text on cream panel >= 4.5:1', () => {
    expect(meetsWcagAa(A11yColors.textMutedOnPanel, A11yColors.panelFill)).toBe(true);
  });

  it('peek button white on blue >= 4.5:1', () => {
    expect(meetsWcagAa(A11yColors.btnPeekText, A11yColors.btnPeekFill)).toBe(true);
  });

  it('go button white on green >= 4.5:1', () => {
    expect(meetsWcagAa(A11yColors.btnGoText, A11yColors.btnGoFill)).toBe(true);
  });

  it('accent title on cream meets large-text AA (>= 3:1)', () => {
    expect(meetsWcagAa(A11yColors.textAccentOnPanel, A11yColors.panelFill, true)).toBe(true);
  });
});
