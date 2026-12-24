/** What to say about a trail, the same on the map, in the list and on its page. */
import type { TrailProperties } from './trailMap';
import { trailPalettes, type TrailStyle } from './trailStyle';

export const directionLabels: Record<
  TrailProperties['direction'],
  string | null
> = {
  'one-way': 'One-way',
  mixed: 'One-way in places',
  disputed: 'Direction unconfirmed',
  unmarked: null,
};

export const trailWarnings = ({
  frozenOnly,
  unconfirmed,
  lastSeen,
}: TrailProperties) => [
  ...(frozenOnly ? ['Cross only when frozen'] : []),
  ...(unconfirmed
    ? [`Last on the ${String(lastSeen ?? 2021)} map. It may not be open.`]
    : []),
];

/** `oldest` is the first map there is, so a trail on it may be older still. */
export const describeAdded = (
  { mapYears: [first] }: TrailProperties,
  oldest: number,
) => {
  if (first === undefined) return null;

  return first === oldest
    ? `On the map since ${String(first)} or earlier`
    : `First on the ${String(first)} map`;
};

/** The color this trail has on the map, in the palette someone chose. */
export const trailColor = (
  { frozenOnly, difficulty }: TrailProperties,
  palette: TrailStyle['colors'],
) =>
  trailPalettes[palette][frozenOnly ? 'frozen' : (difficulty ?? 'unrated')]
    .color;
