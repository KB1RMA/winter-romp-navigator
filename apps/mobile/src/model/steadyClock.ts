/**
 * A clock that never runs back, for how old a position is. A phone that corrects its time while
 * driving would otherwise make an old position look new.
 *
 * `elapsed` may stop while the device sleeps and `wall` may be set back, so whichever moved on more counts.
 * In the app `performance.now()` does stop then, on iOS and Android alike.
 *
 * Its times are only for ages on this device. Times that are saved or sent must come from the device's own clock.
 */
export const createClock = (wall: () => number, elapsed: () => number) => {
  const state = { now: wall(), wall: wall(), elapsed: elapsed() };

  const now = () => {
    const read = { wall: wall(), elapsed: elapsed() };
    state.now += Math.max(
      0,
      read.wall - state.wall,
      read.elapsed - state.elapsed,
    );
    Object.assign(state, read);

    return state.now;
  };

  return {
    now,
    /** When something the device dated happened, on this clock. Never later than now. */
    dated: (timestamp: number) => now() - Math.max(0, wall() - timestamp),
  };
};

export const clock = createClock(Date.now, () => performance.now());
