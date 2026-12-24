/** When to warn a driver who is going against a one-way trail. */
import type { Ahead } from './lookAhead.ts';

/** How a phone or tablet warns: with sound and vibration, vibration only, or not at all. */
export type WrongWayAlert = 'sound' | 'vibrate' | 'off';

export const wrongWayAlertOptions: readonly {
  value: WrongWayAlert;
  label: string;
}[] = [
  { value: 'sound', label: 'Sound + vibrate' },
  { value: 'vibrate', label: 'Vibrate only' },
  { value: 'off', label: 'Off' },
];

/** Long enough not to nag, short enough that it is not forgotten. */
export const REPEAT_MS = 10_000;

/** Only a settled direction and a position that is still current are worth warning about. */
export const isWrongWay = (
  direction: Ahead['direction'] | null,
  current: boolean,
) => current && direction === 'against';

/**
 * Whether to warn now. `lastAt` is when it last did, and is kept while the truck is not going the wrong way, so a
 * position that flickers in and out of it cannot set off one warning after another.
 */
export const isAlertDue = (
  wrongWay: boolean,
  lastAt: number | null,
  now: number,
) => wrongWay && (lastAt === null || now - lastAt >= REPEAT_MS);
