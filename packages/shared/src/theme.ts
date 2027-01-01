import type { Provider } from './accounts.ts';

/**
 * How No Whining looks everywhere: the app, the web map, the website and the account pages.
 * Change a value here and all of them follow. Map trail styles are data, and live with the map.
 */
export const PALETTE = {
  forest: { light: '#1F3D2B', dark: '#3F7A56' },
  accent: { light: '#1F3D2B', dark: '#9FD3AE' },
  orange: { light: '#C2410C', dark: '#C2410C' },
  warning: { light: '#C2410C', dark: '#FF8A50' },
  danger: { light: '#C92A2A', dark: '#C92A2A' },
  dangerText: { light: '#C92A2A', dark: '#FF8787' },
  paper: { light: '#F5F3EC', dark: '#12150F' },
  card: { light: '#FFFFFF', dark: '#1E221C' },
  line: { light: '#DDD9CC', dark: '#3A4035' },
  text: { light: '#1C1F1A', dark: '#ECEEE6' },
  muted: { light: '#62665C', dark: '#A6AB9D' },
  detail: { light: '#3B3F37', dark: '#D5D9CC' },
  placeholder: { light: '#9A9C92', dark: '#6F7468' },
  onFill: { light: '#FFFFFF', dark: '#FFFFFF' },
  good: { light: '#1B6E30', dark: '#69DB7C' },
  caution: { light: '#A33B00', dark: '#FFA94D' },
  unknown: { light: '#FFF3BF', dark: '#4A3F0E' },
  stays: { light: '#E3EEF9', dark: '#1D3347' },
  driveFrame: { light: '#1F3D2B', dark: '#0B0F0C' },
  compassFace: { light: '#FFFFFFB3', dark: '#1E221CBF' },
  compassLocked: { light: '#1F3D2BBF', dark: '#3F7A56D9' },
  easy: { light: '#2B7A3B', dark: '#69DB7C' },
  hard: { light: '#B35900', dark: '#FFA94D' },
  winch: { light: '#A61E4D', dark: '#F783AC' },
  blocked: { light: '#C92A2A', dark: '#FF8787' },
  climbSteep: { light: '#C92A2A', dark: '#FF6B6B' },
  descentSteep: { light: '#1C3FAA', dark: '#748FFC' },
  junction: { light: '#1864AB', dark: '#4DABF7' },
  /** Under white text, like a road sign. */
  junctionFill: { light: '#1864AB', dark: '#1864AB' },
  clear: { light: '#0B7285', dark: '#66D9E8' },
  /** For anything made up: text and edges, then what sits under white text. */
  simulated: { light: '#5F3DC4', dark: '#B197FC' },
  simulatedFill: { light: '#5F3DC4', dark: '#5F3DC4' },
  /** Behind the map while it loads, the same in either theme. */
  mapBackground: { light: '#3E4A3C', dark: '#3E4A3C' },
} as const;

export type ColorName = keyof typeof PALETTE;

/**
 * Each company's own colors for its sign-in button, as its rules ask. Facebook's older blue is
 * too light for white text.
 */
export const PROVIDER_COLORS = {
  apple: { fill: '#000000', edge: '#000000', text: '#FFFFFF' },
  google: { fill: '#FFFFFF', edge: '#747775', text: '#1F1F1F' },
  facebook: { fill: '#0866FF', edge: '#0866FF', text: '#FFFFFF' },
} as const satisfies Record<
  Provider,
  { fill: string; edge: string; text: string }
>;

/** Corner sizes, in points or CSS pixels. */
export const RADIUS = { control: 10, button: 12, card: 14 } as const;

/** The smallest touch target: people wear gloves. */
export const TOUCH_TARGET = 48;

export const WEB_FONT = 'system-ui, sans-serif';

const declarations = (mode: 'light' | 'dark') =>
  Object.entries(PALETTE)
    .map(([name, color]) => `--${name}:${color[mode]};`)
    .join('');

const fixed = [
  ...Object.entries(PROVIDER_COLORS).flatMap(([provider, parts]) =>
    Object.entries(parts).map(
      ([part, color]) => `--${provider}-${part}:${color};`,
    ),
  ),
  ...Object.entries(RADIUS).map(
    ([name, size]) => `--radius-${name}:${size}px;`,
  ),
  `--touch:${TOUCH_TARGET}px;`,
  `--font:${WEB_FONT};`,
].join('');

/** The theme as CSS variables, such as var(--paper), following the system's light or dark. */
export const THEME_CSS = `:root{color-scheme:light dark;${declarations('light')}${fixed}}@media (prefers-color-scheme:dark){:root{${declarations('dark')}}}`;

/** Colors the browser's own bar like the header, in light and dark. */
export const THEME_COLORS = (['light', 'dark'] as const).map((mode) => ({
  media: `(prefers-color-scheme: ${mode})`,
  color: PALETTE.forest[mode],
}));
