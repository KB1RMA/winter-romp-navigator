import { useEffect, useState } from 'react';

const TICK_MS = 15_000;

/** The current time by the clock `read`, refreshed often enough for "2 min ago" labels. */
export const useNow = (tickMs = TICK_MS, read = Date.now) => {
  const [now, setNow] = useState(read);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(read());
    }, tickMs);

    return () => {
      clearInterval(timer);
    };
  }, [tickMs, read]);

  return now;
};
