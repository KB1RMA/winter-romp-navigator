/** How far off a shared position may be, by the phone's own estimate. */
import type { Position } from './event.ts';

/** Up to this many meters, a position can tell which trail someone is on. */
export const GOOD_ERROR_M = 40;

/** Beyond this many meters, a position is held back. A judgment, not a measurement: see issue 16. */
export const MAX_SHARED_ERROR_M = 250;

/** Whether a position may only be shown marked with its error. An unknown error never counts as good. */
export const isRough = ({ accuracy }: Pick<Position, 'accuracy'>) =>
  accuracy === null || accuracy > GOOD_ERROR_M;

/** Whether a phone's position is worth showing to anyone else. */
export const isShareable = ({ accuracy }: Pick<Position, 'accuracy'>) =>
  accuracy !== null && accuracy <= MAX_SHARED_ERROR_M;
