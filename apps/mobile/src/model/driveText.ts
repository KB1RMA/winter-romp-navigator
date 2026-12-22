/** Short words for the driving view, read at a glance from arm's length. */
import { steepness } from './hills.ts';
import type { Ahead, NextJunction, Turn } from './lookAhead';
import type { Network } from './network';
import type { Whereabouts } from './trailMatch';

export type Tone = 'normal' | 'good' | 'caution' | 'danger';
export type Line = { text: string; tone: Tone };

const FEET = 3.28084;

/** Rounded to what GPS can support: "80 ft", "450 ft", "0.4 mi". */
export const formatAhead = (meters: number) => {
  const feet = Math.max(0, meters) * FEET;
  if (feet >= 1000) return `${(feet / 5280).toFixed(1)} mi`;
  const step = feet < 200 ? 10 : 50;

  return `${Math.round(feet / step) * step} ft`;
};

const formatSeconds = (ms: number) => {
  const seconds = Math.round(ms / 1000);

  return seconds < 90 ? `${seconds} sec` : `${Math.round(seconds / 60)} min`;
};

const nameList = (names: string[]) =>
  names.length > 2
    ? `${names.slice(0, -1).join(', ')} or ${names.at(-1) ?? ''}`
    : names.join(' or ');

/** Says what the big words under it mean. */
export const labelPlace = ({ status }: Whereabouts) =>
  status === 'on' ? "You're on" : 'Your position';

/** Where the truck is, or plainly why that is not known. */
export const describePlace = (
  network: Network,
  where: Whereabouts,
): { title: string; detail: string | null } => {
  const nameOf = (id: string) =>
    network.trails.find((trail) => trail.id === id)?.name ?? '';

  switch (where.status) {
    case 'waiting':
      return { title: 'Finding your position', detail: null };
    case 'old':
      return {
        title: 'GPS lost',
        detail: `Last position ${formatSeconds(where.ageMs)} ago`,
      };
    case 'off':
      return { title: 'Off trail', detail: null };
    case 'unsure':
      return where.reason === 'accuracy'
        ? { title: 'Weak GPS', detail: 'Too inaccurate to tell the trail' }
        : {
            title: 'Not sure which trail',
            detail:
              where.maybe.length > 1
                ? nameList([...new Set(where.maybe.map(nameOf))].slice(0, 3))
                : null,
          };

    case 'on': {
      const [name = '', ...others] = [
        ...new Set(where.sharing.map(({ trailId }) => nameOf(trailId))),
      ];

      return {
        title: name,
        detail: others.length > 0 ? `Also ${others.join(', ')}` : null,
      };
    }
  }
};

const directionLine = (direction: Ahead['direction']): Line => {
  switch (direction) {
    case 'against':
      return { text: 'WRONG WAY on a one-way trail', tone: 'danger' };
    case 'allowed':
      return { text: 'One-way, your way', tone: 'good' };
    case 'one-way':
      return { text: 'One-way: check your direction', tone: 'caution' };
    case 'unconfirmed':
      return { text: 'Direction unconfirmed', tone: 'caution' };
    case 'unmarked':
      return { text: 'Direction not marked', tone: 'normal' };
  }
};

/** "Steep descent in 300 ft, up to about 12% for 200 ft" */
const describeHill = ({
  percent,
  distance,
  length,
}: NonNullable<Ahead['hill']>): Line => ({
  text: `${steepness(percent) === 2 ? 'Very steep' : 'Steep'} ${
    percent > 0 ? 'climb' : 'descent'
  } ${distance < 15 ? 'now' : `in ${formatAhead(distance)}`}, up to about ${Math.abs(percent)}% for ${formatAhead(length)}`,
  tone: 'caution',
});

/** What to know about the current trail, most important first. */
export const describeTrail = ({
  trail,
  direction,
  frozenOnly,
  hill,
}: Ahead): Line[] => [
  directionLine(direction),
  ...(frozenOnly
    ? [{ text: 'Cross only when frozen', tone: 'caution' as const }]
    : []),
  ...(trail.unconfirmed
    ? [{ text: 'Only on an older map', tone: 'caution' as const }]
    : []),
  ...(hill ? [describeHill(hill)] : []),
];

export const sideLabels: Record<Turn['side'], string> = {
  ahead: 'Ahead',
  'slight-left': 'Slight left',
  left: 'Left',
  'sharp-left': 'Sharp left',
  'slight-right': 'Slight right',
  right: 'Right',
  'sharp-right': 'Sharp right',
};

export const describeTurn = ({
  trails,
  direction,
}: Turn): { name: string; warning: Line | null } => {
  const name = [...new Set(trails.map((trail) => trail.name))]
    .slice(0, 2)
    .join(' / ');
  if (direction === 'against')
    return { name, warning: { text: 'One-way, do not enter', tone: 'danger' } };
  if (trails.some(({ frozenOnly }) => frozenOnly))
    return { name, warning: { text: 'Only when frozen', tone: 'caution' } };

  return {
    name,
    warning:
      direction === 'unconfirmed'
        ? { text: 'Direction unconfirmed', tone: 'caution' }
        : null,
  };
};

/** What to say about what is coming up when there is no junction to show. */
export const describeNext = (
  ahead: Ahead,
  next: NextJunction | undefined,
): string | null => {
  if (next) return null;
  if (ahead.end !== null) return `Trail ends in ${formatAhead(ahead.end)}`;

  return ahead.way === null
    ? 'Drive on to see what is ahead'
    : 'No junction ahead on this trail';
};

/** The junction after next, for a truck that stays on its trail. Null when it cannot, or nothing can be entered there. */
export const describeAfter = ([next, after]: NextJunction[]): string | null => {
  if (
    !next?.turns.some(
      ({ stays, direction }) => stays && direction !== 'against',
    )
  )
    return null;
  const ways = (after?.turns ?? [])
    .filter(({ stays, direction }) => !stays && direction !== 'against')
    .map((turn) => `${sideLabels[turn.side]} ${describeTurn(turn).name}`);

  return after && ways.length > 0
    ? `Stay on, then in ${formatAhead(after.distance)}: ${ways.join(', ')}`
    : null;
};
