/**
 * Keeps the screen on while the page is in front. Returns a function that lets it sleep again.
 * A browser lets go whenever the page is hidden, and may refuse, such as to save the battery.
 */
export const keepScreenOn = () => {
  if (!('wakeLock' in navigator)) return () => undefined;
  const held: { lock: WakeLockSentinel | null; over: boolean } = {
    lock: null,
    over: false,
  };

  const letGo = (lock: WakeLockSentinel | null) => {
    lock?.release().catch(() => undefined);
  };

  const hold = () => {
    if (document.visibilityState !== 'visible') return;
    navigator.wakeLock.request('screen').then(
      (lock) => {
        if (held.over) letGo(lock);
        else held.lock = lock;
      },
      () => undefined,
    );
  };

  hold();
  document.addEventListener('visibilitychange', hold);

  return () => {
    held.over = true;
    document.removeEventListener('visibilitychange', hold);
    letGo(held.lock);
  };
};
