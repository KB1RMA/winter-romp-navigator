import { useEffect, useState } from 'react';

const TICK_MS = 15_000;

/** The current time, refreshed often enough for "2 min ago" labels. */
export const useNow = (tickMs = TICK_MS) => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, tickMs);

    return () => {
      clearInterval(timer);
    };
  }, [tickMs]);

  return now;
};
