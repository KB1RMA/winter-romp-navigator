/** Which positions go to the group, and what the person sharing is told about them. */
import { isRough, type Position } from '@romp/shared';
import { distanceMeters, formatAge } from './geo.ts';

// Moving trucks report often. Parked ones check in once a minute so they still count as present.
const MOVING_INTERVAL_MS = 8_000;
const PARKED_INTERVAL_MS = 60_000;
const MOVED_METERS = 10;

/** Longer than a passing gap under trees. */
const WAITING_MS = 60_000;

/** Whether to send this position, given the last one sent. */
export const isDue = (position: Position, last: Position | null) => {
  if (!last) return true;
  const elapsed = position.at - last.at;
  if (elapsed <= 0) return false;
  if (elapsed >= PARKED_INTERVAL_MS) return true;
  const rough = isRough(position);
  // A good position corrects a rough one right away, and is not given up for one until it is a minute old.
  if (rough !== isRough(last)) return !rough;
  const moved = distanceMeters(
    [last.lon, last.lat],
    [position.lon, position.lat],
  );

  // Within its own error, a rough position has not shown that the truck moved.
  return (
    elapsed >= MOVING_INTERVAL_MS &&
    moved > (rough ? (position.accuracy ?? Infinity) : MOVED_METERS)
  );
};

/** How far off a position may be, such as "±150 m". Empty when it is good. */
export const formatError = (position: Pick<Position, 'accuracy'>) => {
  if (!isRough(position)) return '';

  return position.accuracy === null
    ? 'accuracy unknown'
    : `±${String(Math.ceil(position.accuracy / 10) * 10)} m`;
};

/** A position's age, and its error unless it is good, such as "2 min ago · ±150 m". */
export const describePosition = (
  position: Pick<Position, 'at' | 'accuracy'>,
  now: number,
) =>
  [formatAge(position.at, now), formatError(position)]
    .filter(Boolean)
    .join(' · ');

/** What the group sees of this truck while it shares, or null when that is a good position. */
export const sharingProblem = (
  {
    lastSent,
    usableFixAt,
  }: {
    lastSent: Position | null;
    /** When this phone last had a position good enough to share. */
    usableFixAt: number | null;
  },
  now: number,
) => {
  if (usableFixAt !== null && now - usableFixAt > WAITING_MS)
    return `Waiting for a better GPS signal. ${
      lastSent
        ? 'Your group sees your last position and its age.'
        : "Your group can't see your truck yet."
    }`;

  return lastSent && isRough(lastSent)
    ? `Weak GPS signal. Your group sees roughly where you are (${formatError(lastSent)}).`
    : null;
};
