/** Which positions go to the group, and what the person sharing is told about them. */
import { isRough, type Position, type PublishedGroup } from '@romp/shared';
import { distanceMeters, formatAge } from './geo.ts';

// Moving trucks report often. Parked ones check in once a minute so they still count as present.
const MOVING_INTERVAL_MS = 8_000;
const PARKED_INTERVAL_MS = 60_000;
const MOVED_METERS = 10;

/** Sharing switches itself off after this long. */
export const SHARING_LIMIT_MS = 10 * 3_600_000;

/** Longer than a passing gap under trees. */
const WAITING_MS = 60_000;

/** A parked truck may go over two minutes between positions while GPS comes and goes. */
const UNSENT_MS = 150_000;

/** Whether to send this position, given the last one sent and when the phone last had a good one. */
export const isDue = (
  position: Position,
  last: Position | null,
  goodAt: number | null = null,
) => {
  if (!last) return true;
  const elapsed = position.at - last.at;
  if (elapsed <= 0) return false;
  const rough = isRough(position);
  // A good position corrects a rough one right away. A rough one waits until there has been no good one for a while.
  if (rough && !isRough(last))
    return position.at - Math.max(last.at, goodAt ?? 0) >= PARKED_INTERVAL_MS;
  if (!rough && isRough(last)) return true;
  if (elapsed >= PARKED_INTERVAL_MS) return true;
  if (elapsed < MOVING_INTERVAL_MS) return false;
  const moved = distanceMeters(
    [last.lon, last.lat],
    [position.lon, position.lat],
  );
  if (!rough) return moved > MOVED_METERS;
  const error = position.accuracy ?? Infinity;

  // Within its own error, a rough position has not shown that the truck moved. A much better one is still worth sending.
  return moved > error || error <= (last.accuracy ?? Infinity) / 2;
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

/** A published group's age, and whether its center is only approximate. */
export const describeGroupPosition = (
  { at, approximate }: Pick<PublishedGroup, 'at' | 'approximate'>,
  now: number,
) =>
  [formatAge(at, now), approximate ? 'approximate' : '']
    .filter(Boolean)
    .join(' · ');

/** What is wrong with sharing, in a word or two for the map and in full, or null when the group sees a good position. */
export const sharingProblem = (
  {
    sharingUntil,
    lastSent,
    usableFixAt,
    oldPositionLeft,
  }: {
    sharingUntil: number;
    lastSent: Position | null;
    /** When this phone last had a position good enough to share. */
    usableFixAt: number | null;
    /** One from before sharing was last switched off could not be removed yet. */
    oldPositionLeft: boolean;
  },
  now: number,
): { short: string; full: string } | null => {
  const seen = lastSent
    ? 'Your group sees your last position and its age.'
    : oldPositionLeft
      ? 'Your group may still see an older position.'
      : "Your group can't see your truck yet.";
  if (usableFixAt !== null && now - usableFixAt > WAITING_MS)
    return {
      short: 'weak GPS',
      full: `Waiting for a better GPS signal. ${seen}`,
    };
  const sentAt = lastSent?.at ?? sharingUntil - SHARING_LIMIT_MS;
  // Either way: a clock set back stops positions too.
  if (Math.abs(now - sentAt) > UNSENT_MS)
    return {
      short: 'not sending',
      full: `Your position isn't getting through. ${seen}`,
    };

  return lastSent && isRough(lastSent)
    ? {
        short: 'weak GPS',
        full: `Weak GPS signal. Your group sees roughly where you are (${formatError(lastSent)}).`,
      }
    : null;
};
