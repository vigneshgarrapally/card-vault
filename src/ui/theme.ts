/** Design tokens from the "MVP · build this" canvas: the dark palette and its "Light theme" partner. */
const dark = {
  bg: '#0E1012',
  surface: '#181B1E',
  bar: '#15181B',
  barLine: '#23272B',
  chip: '#22262A',
  border: '#2E3338',
  /** Dashed add chip, switch track when off. */
  borderStrong: '#4A5056',
  /** Dashed boxes (CVV, hidden notes). */
  borderDashed: '#3A4046',
  divider: '#262A2E',
  text: '#EEF0F1',
  textSoft: '#C5CACF',
  /** Text on the type badges. */
  badgeText: '#DDE3EA',
  textMuted: '#A1A7AD',
  /** Lime as a fill: primary buttons, +, switches on. */
  accent: '#D4F27A',
  onAccent: '#0E1012',
  /** Lime as text, links, active icons and borders. */
  accentText: '#D4F27A',
  accentSoft: '#343D22',
  danger: '#F2A08A',
  dangerSoft: '#3A2222',
  dangerBorder: '#5A2F28',
  warn: '#FDBA74',
  /** Second line of a warning banner. */
  warnSub: '#F5CFA0',
  warnSoft: '#3D2E1A',
  call: '#F4A7B0',
  badgeCredit: '#2B3550',
  badgeDebit: '#22303A',
  badgeSavings: '#2A3A2A',
  scrim: 'rgba(5,6,7,0.72)',
  /** The Add menu's half circle. */
  menu: '#1A1D21',
  menuLine: '#2A2F34',
};

export type Palette = Record<keyof typeof dark, string>;

const light: Palette = {
  bg: '#F4F5F2',
  surface: '#FFFFFF',
  bar: '#FFFFFF',
  barLine: '#E1E4DF',
  chip: '#ECEEEA',
  border: '#D3D8D1',
  borderStrong: '#8F968E',
  borderDashed: '#B9BFB6',
  divider: '#E7E9E5',
  text: '#15181B',
  textSoft: '#2A3036',
  badgeText: '#2A3036',
  textMuted: '#5C636A',
  accent: '#D4F27A',
  onAccent: '#15181B',
  accentText: '#3F5A00',
  accentSoft: '#E9F5C8',
  danger: '#B42318',
  dangerSoft: '#FDECEA',
  dangerBorder: '#F0B8B0',
  warn: '#8A4200',
  warnSub: '#7A3E00',
  warnSoft: '#FFF1DC',
  call: '#B4234A',
  badgeCredit: '#E3E7F5',
  badgeDebit: '#E1ECF3',
  badgeSavings: '#E3EFE3',
  scrim: 'rgba(21,24,27,0.6)',
  menu: '#FFFFFF',
  menuLine: '#E1E4DF',
};

export const palettes: Record<'dark' | 'light', Palette> = { dark, light };
export type Scheme = keyof typeof palettes;

/** Profile → Appearance. System follows the phone's dark/light setting. */
export const APPEARANCES = ['dark', 'light', 'system'] as const;
export type Appearance = (typeof APPEARANCES)[number];

/** Family names are the bundled .ttf file names (see the expo-font plugin in app.json). */
export const fonts = {
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  heading: 'SpaceGrotesk_700Bold',
  mono: 'JetBrainsMono_400Regular',
} as const;
