/** How people like their trails drawn. Every choice is resolved here, and `mapStyle` draws the result. */

/** One color for each difficulty, or unrated, plus trails to use only when the ground is frozen. */
export type TrailColors = Record<
  'easy' | 'moderate' | 'hard' | 'unrated' | 'frozen',
  { color: string; name: string }
>;

const LIGHT_BLUE = { color: '#B2EBF2', name: 'Pale blue' };
const TEAL = { color: '#00B29A', name: 'Teal' };
const BLUE = { color: '#339AF0', name: 'Blue' };
const YELLOW = { color: '#FFE066', name: 'Yellow' };
const LIME = { color: '#C0FF33', name: 'Lime' };
const PINK = { color: '#FF6FC8', name: 'Pink' };
const WHITE = { color: '#F8F9FA', name: 'White' };

/** Every trail the same, but frozen only ones stay apart: it matters too much to hide. */
const oneColor = (
  all: { color: string; name: string },
  frozen: { color: string; name: string },
): TrailColors => ({
  easy: all,
  moderate: all,
  hard: all,
  unrated: all,
  frozen,
});

/**
 * No purple or gray: those mean simulated and old. Easy and hard differ in lightness, so they can be told apart
 * without telling red from green.
 */
export const trailPalettes = {
  standard: {
    easy: { color: '#8CE99A', name: 'Light green' },
    moderate: BLUE,
    hard: { color: '#F03E3E', name: 'Red' },
    unrated: YELLOW,
    frozen: LIGHT_BLUE,
  },
  'color-blind': {
    easy: YELLOW,
    moderate: BLUE,
    hard: { color: '#E03131', name: 'Red' },
    unrated: WHITE,
    frozen: TEAL,
  },
  yellow: oneColor(YELLOW, TEAL),
  lime: oneColor(LIME, BLUE),
  pink: oneColor(PINK, YELLOW),
  white: oneColor(WHITE, BLUE),
} satisfies Record<string, TrailColors>;

/** The choices for each setting, with what to call them. The first is the standard one. */
export const trailStyleOptions = {
  thickness: [
    { value: 'normal', label: 'Normal' },
    { value: 'thick', label: 'Thick' },
    { value: 'extra', label: 'Extra thick' },
  ],
  colors: [
    { value: 'standard', label: 'By difficulty' },
    { value: 'color-blind', label: 'Color-blind friendly' },
    { value: 'yellow', label: 'All yellow' },
    { value: 'lime', label: 'All lime' },
    { value: 'pink', label: 'All pink' },
    { value: 'white', label: 'All white' },
  ],
  background: [
    { value: 'normal', label: 'Normal' },
    { value: 'dimmed', label: 'Dimmed' },
    { value: 'very-dim', label: 'Very dim' },
  ],
  textSize: [
    { value: 'normal', label: 'Normal' },
    { value: 'large', label: 'Large' },
    { value: 'extra', label: 'Extra large' },
  ],
  highlight: [
    { value: 'edge', label: 'White edge' },
    { value: 'glow', label: 'Bright glow' },
  ],
  // There is no "closer in": it could hide a one-way arrow or a ? from someone driving.
  markings: [
    { value: 'normal', label: 'Normal' },
    { value: 'farther', label: 'From farther out' },
    { value: 'farthest', label: 'From farthest out' },
  ],
} as const;

type Options = typeof trailStyleOptions;
export type TrailStyle = {
  [Setting in keyof Options]: Options[Setting][number]['value'];
};

export const standardTrailStyle: TrailStyle = {
  thickness: 'normal',
  colors: 'standard',
  background: 'normal',
  textSize: 'normal',
  highlight: 'edge',
  markings: 'normal',
};

/** Each sets every option, which can then be changed one by one. */
export const quickStyles = [
  { value: 'standard', label: 'Standard', style: standardTrailStyle },
  {
    value: 'high-visibility',
    label: 'High visibility',
    style: {
      ...standardTrailStyle,
      thickness: 'thick',
      background: 'dimmed',
      textSize: 'large',
      highlight: 'glow',
    },
  },
  {
    value: 'color-blind',
    label: 'Color-blind friendly',
    style: { ...standardTrailStyle, colors: 'color-blind' },
  },
] as const satisfies readonly {
  value: string;
  label: string;
  style: TrailStyle;
}[];
export type QuickStyle = (typeof quickStyles)[number]['value'];

/**
 * A full style from what was saved. Anything missing or unknown, say from a newer version of the app, is standard.
 */
export const resolveTrailStyle = (
  saved: Partial<Record<keyof TrailStyle, unknown>> = {},
): TrailStyle => {
  const pick = <Setting extends keyof TrailStyle>(setting: Setting) => {
    const known: readonly { value: string }[] = trailStyleOptions[setting];

    return known.some(({ value }) => value === saved[setting])
      ? (saved[setting] as TrailStyle[Setting])
      : standardTrailStyle[setting];
  };

  return {
    thickness: pick('thickness'),
    colors: pick('colors'),
    background: pick('background'),
    textSize: pick('textSize'),
    highlight: pick('highlight'),
    markings: pick('markings'),
  };
};

/** The quick style these choices add up to, or null once one has been changed. */
export const quickStyleOf = (style: TrailStyle): QuickStyle | null =>
  quickStyles.find((quick) =>
    (Object.keys(style) as (keyof TrailStyle)[]).every(
      (setting) => quick.style[setting] === style[setting],
    ),
  )?.value ?? null;

export const lineScale: Record<TrailStyle['thickness'], number> = {
  normal: 1,
  thick: 1.35,
  extra: 1.7,
};

export const textScale: Record<TrailStyle['textSize'], number> = {
  normal: 1,
  large: 1.25,
  extra: 1.5,
};

/** How many zoom levels sooner than usual names, arrows and question marks appear. */
export const markingLead: Record<TrailStyle['markings'], number> = {
  normal: 0,
  farther: 1,
  farthest: 2,
};

/** How bright the ground pictures stay. Trails and marks are never dimmed. */
export const groundBrightness: Record<TrailStyle['background'], number> = {
  normal: 1,
  dimmed: 0.65,
  'very-dim': 0.4,
};
