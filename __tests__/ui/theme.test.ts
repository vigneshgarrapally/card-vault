import { APPEARANCES, palettes } from '@/ui/theme';

/** WCAG 2 relative luminance and contrast ratio. */
const channel = (v: number) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 0xff) + 0.0722 * channel(n & 0xff);
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

test('the formula matches known values', () => {
  expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21);
  expect(contrast('#FFFFFF', '#FFFFFF')).toBeCloseTo(1);
});

test('both palettes have the same tokens', () => {
  expect(Object.keys(palettes.light).sort()).toEqual(Object.keys(palettes.dark).sort());
  expect(APPEARANCES).toEqual(['dark', 'light', 'system']);
});

const TEXT = ['text', 'textSoft', 'textMuted', 'accentText', 'danger', 'warn', 'call'] as const;
const BACKGROUNDS = ['bg', 'surface', 'chip'] as const;

describe.each(['dark', 'light'] as const)('%s palette', (scheme) => {
  const c = palettes[scheme];
  test.each(TEXT)('%s reads at 4.5:1 on bg, surface and chip', (fg) => {
    for (const bg of BACKGROUNDS) expect(contrast(c[fg], c[bg])).toBeGreaterThanOrEqual(4.5);
  });
  test('pairs on tinted fills read at 4.5:1', () => {
    expect(contrast(c.onAccent, c.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.accentText, c.accentSoft)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.warn, c.warnSoft)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.warnSub, c.warnSoft)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.danger, c.dangerSoft)).toBeGreaterThanOrEqual(4.5);
    for (const b of [c.badgeCredit, c.badgeDebit, c.badgeSavings]) {
      expect(contrast(c.badgeText, b)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

test('dark keeps the colours from before the light theme', () => {
  const d = palettes.dark;
  expect([d.bg, d.surface, d.chip, d.border, d.text, d.textMuted]).toEqual([
    '#0E1012',
    '#181B1E',
    '#22262A',
    '#2E3338',
    '#EEF0F1',
    '#A1A7AD',
  ]);
  expect([d.accent, d.accentText, d.onAccent, d.danger, d.warn]).toEqual([
    '#D4F27A',
    '#D4F27A',
    '#0E1012',
    '#F2A08A',
    '#FDBA74',
  ]);
});
