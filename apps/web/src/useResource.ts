import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { messageOf } from './api';

type Held<T> = { key: string; data?: T; error?: unknown };

/**
 * Something on the server, fetched when `key` changes and again every `everyMs`. A failed
 * refresh keeps the last answer and says so.
 */
export const useResource = <T>(
  key: string,
  load: () => Promise<T>,
  everyMs = 0,
) => {
  const [turn, setTurn] = useState(0);
  const [held, setHeld] = useState<Held<T>>({ key });
  const get = useEffectEvent(load);

  useEffect(() => {
    let over = false;
    let asked = 0;
    let shown = 0;

    const refresh = () => {
      const mine = ++asked;

      const current = () => {
        if (over || mine < shown) return false;
        shown = mine;

        return true;
      };

      get().then(
        (data) => {
          if (current()) setHeld({ key, data });
        },
        (error: unknown) => {
          if (current())
            setHeld((before) => ({
              ...(before.key === key ? before : { key }),
              error,
            }));
        },
      );
    };

    refresh();
    const timer = everyMs ? setInterval(refresh, everyMs) : undefined;

    return () => {
      over = true;
      clearInterval(timer);
    };
  }, [key, turn, everyMs]);

  const current: Held<T> = held.key === key ? held : { key };

  const reload = useCallback(() => {
    setTurn((count) => count + 1);
  }, []);

  return { data: current.data, error: current.error, reload };
};

/** A change to the server, one at a time, with what went wrong. */
export const useAction = () => {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  return {
    busy,
    problem,
    run: (work: () => Promise<unknown>) => {
      setBusy(true);
      setProblem(null);
      work()
        .catch((error: unknown) => {
          setProblem(messageOf(error));
        })
        .finally(() => {
          setBusy(false);
        });
    },
  };
};

/** Now, kept current, so that ages on screen never stand still. */
export const useNow = (everyMs = 15_000, read = Date.now) => {
  const [now, setNow] = useState(read);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(read());
    }, everyMs);

    return () => {
      clearInterval(timer);
    };
  }, [everyMs, read]);

  return now;
};
