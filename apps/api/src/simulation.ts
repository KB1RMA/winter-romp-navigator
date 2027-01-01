import type {
  LngLat,
  Member,
  SimulatedRoute,
  SimulationStatus,
  StartSimulation,
} from '@romp/shared';

/**
 * Made-up groups driving the trails, for trying the app out away from the event.
 *
 * Nothing here touches real groups. Every position is worked out from the start time when
 * someone asks, so nothing runs in the background. Every name starts with "Simulated",
 * because app versions from before the `simulated` flag only show the name.
 */
export type Simulation = Pick<StartSimulation, 'groups' | 'routes'> & {
  /** Public id of the real group that also sees simulated members, if any. */
  groupId: string | null;
  startedAt: number;
  endsAt: number;
};

/** Whether this server may run one. Off for the real event: see wrangler.jsonc. */
export const allowsSimulation = ({ SIMULATION }: { SIMULATION: string }) =>
  SIMULATION === 'on';

type Behavior = 'moving' | 'stopped' | 'quiet';
type Place = { lat: number; lon: number; heading: number };

/** Meters per second: about 9 mph. */
const SPEED = 4;
const TRUCK_GAP_M = 30;
/** How long trucks wait at the end of a one-way route before starting over, in meters not driven. */
const REST_M = 240;
/** Routes that end this close to where they started are driven around and around. */
const LOOP_M = 30;
/** When the quiet ones lose their signal. */
export const QUIET_AFTER_MS = 2 * 60_000;

/** The first three cover the useful cases, so a simulation always has at least those. */
const GROUPS: {
  name: string;
  tag: string;
  trucks: number;
  behavior: Behavior;
}[] = [
  { name: 'Series', tag: 'Moving', trucks: 4, behavior: 'moving' },
  { name: 'Camels', tag: 'Stopped', trucks: 3, behavior: 'stopped' },
  { name: 'Tail End', tag: 'Goes quiet', trucks: 2, behavior: 'quiet' },
  { name: 'Defenders', tag: 'Moving', trucks: 5, behavior: 'moving' },
  { name: 'Discos', tag: 'Moving', trucks: 3, behavior: 'moving' },
  { name: 'One Truck', tag: 'Moving', trucks: 1, behavior: 'moving' },
];
const MEMBERS: { name: string; truck: string; behavior: Behavior | null }[] = [
  { name: 'Alex', truck: 'Moving', behavior: 'moving' },
  { name: 'Jo', truck: 'Stopped', behavior: 'stopped' },
  { name: 'Sam', truck: 'Goes quiet', behavior: 'quiet' },
  { name: 'Robin', truck: 'Not sharing', behavior: null },
];

const RADIANS = Math.PI / 180;
const METERS_PER_DEGREE = 111_195;

/** East and north, in meters. Flat, which is close enough within one event. */
const offset = ([lon1, lat1]: LngLat, [lon2, lat2]: LngLat) => ({
  east: (lon2 - lon1) * Math.cos(lat1 * RADIANS) * METERS_PER_DEGREE,
  north: (lat2 - lat1) * METERS_PER_DEGREE,
});

const distance = (from: LngLat, to: LngLat) => {
  const { east, north } = offset(from, to);

  return Math.hypot(east, north);
};

type Leg = { from: LngLat; to: LngLat; start: number; length: number };
type Path = { legs: Leg[]; length: number };

const measure = (line: LngLat[]): Path =>
  line.slice(1).reduce<Path>(
    ({ legs, length }, to, index) => {
      const from = line[index] ?? to;
      const leg = { from, to, start: length, length: distance(from, to) };

      return leg.length > 0
        ? { legs: [...legs, leg], length: length + leg.length }
        : { legs, length };
    },
    { legs: [], length: 0 },
  );

const placeOn = ({ legs }: Path, at: number, forward: boolean): Place[] => {
  const leg = legs.findLast(({ start }) => start <= at) ?? legs[0];
  if (!leg) return [];
  const share = Math.min(1, Math.max(0, (at - leg.start) / leg.length));
  const { east, north } = forward
    ? offset(leg.from, leg.to)
    : offset(leg.to, leg.from);

  return [
    {
      lon: leg.from[0] + (leg.to[0] - leg.from[0]) * share,
      lat: leg.from[1] + (leg.to[1] - leg.from[1]) * share,
      heading: (Math.atan2(east, north) / RADIANS + 360) % 360,
    },
  ];
};

const wrap = (value: number, size: number) => ((value % size) + size) % size;

/** Where a line of trucks is once the first has driven this far. Never against a one-way route. */
export const convoy = (
  { line, oneWay }: SimulatedRoute,
  driven: number,
  trucks: number,
): Place[] => {
  const path = measure(line);
  const { length } = path;
  const first = line[0];
  const last = line.at(-1);
  if (!first || !last || length === 0) return [];
  const loops = distance(first, last) <= LOOP_M;
  // Everyone starts over together, or the group's center would land between the two ends.
  const lead = wrap(driven, length + REST_M);

  return Array.from({ length: trucks }, (_, index) => index * TRUCK_GAP_M)
    .map((behind) => {
      if (loops) return { at: wrap(driven - behind, length), forward: true };
      if (oneWay)
        return {
          at: Math.min(length, Math.max(0, lead - behind)),
          forward: true,
        };
      const there = wrap(driven - behind, 2 * length);

      return there <= length
        ? { at: there, forward: true }
        : { at: 2 * length - there, forward: false };
    })
    .flatMap(({ at, forward }) => placeOn(path, at, forward));
};

/** The trucks' last reports. Quiet ones stop reporting, so theirs get old like a real one. */
const drive = (
  { routes, startedAt }: Simulation,
  {
    behavior,
    trucks,
    seat,
  }: { behavior: Behavior; trucks: number; seat: number },
  now: number,
) => {
  const route = routes[seat % routes.length];
  if (!route) return [];
  const at =
    behavior === 'quiet' ? Math.min(now, startedAt + QUIET_AFTER_MS) : now;
  const driving = behavior === 'stopped' ? 0 : (at - startedAt) / 1000;
  // Spread out, for when there are fewer routes than groups.
  const ahead = (trucks + 1) * TRUCK_GAP_M + seat * 70;

  return convoy(route, ahead + driving * SPEED, trucks).map((place) => ({
    ...place,
    at,
    speed: behavior === 'stopped' ? 0 : SPEED,
  }));
};

export const isRunning = ({ endsAt }: Simulation, now: number) => endsAt > now;

/** In the same form as reports from real groups, so both go through the same code. */
export const simulatedReports = (simulation: Simulation, now: number) =>
  GROUPS.slice(0, simulation.groups).map(
    ({ name, tag, trucks, behavior }, seat) => ({
      id: `simulated-${seat + 1}`,
      name: `Simulated ${name}`,
      tag,
      trucks: drive(simulation, { behavior, trucks, seat }, now).map(
        ({ lat, lon, at }) => ({ lat, lon, at, accuracy: 5 }),
      ),
    }),
  );

export const simulatedMembers = (
  simulation: Simulation,
  now: number,
): Member[] =>
  MEMBERS.map(({ name, truck, behavior }, index) => {
    const [place] = behavior
      ? drive(
          simulation,
          { behavior, trucks: 1, seat: simulation.groups + index },
          now,
        )
      : [];

    return {
      id: `simulated-member-${index + 1}`,
      name: `Simulated ${name}`,
      truck,
      leader: false,
      simulated: true,
      position: place ? { ...place, accuracy: 5, source: 'app' } : null,
    };
  });

export const statusOf = ({
  endsAt,
  groups,
  groupId,
}: Simulation): SimulationStatus => ({
  endsAt,
  groups,
  members: groupId ? MEMBERS.length : 0,
});
