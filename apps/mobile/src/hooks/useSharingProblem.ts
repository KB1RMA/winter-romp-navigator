import { sharingProblem } from '@/model/sharing';
import { useAppState } from './useAppState';

/** What keeps the group from seeing where this phone is, while it shares. */
export const useSharingProblem = (now: number) => {
  const { session, sharingUntil, lastSent, usableFixAt, positionToClear } =
    useAppState();

  return session && sharingUntil
    ? sharingProblem(
        {
          sharingUntil,
          lastSent,
          usableFixAt,
          oldPositionLeft: positionToClear?.token === session.token,
        },
        now,
      )
    : null;
};
