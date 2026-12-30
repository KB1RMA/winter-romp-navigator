import type { SimulationStatus } from '@romp/shared';
import { useEffect, useState } from 'react';
import { ApiError, api } from '@/services/api';

/** What the organizer's server is simulating. `allowed` is null until it says whether it does that at all. */
export const useSimulation = (token: string) => {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [status, setStatus] = useState<SimulationStatus | null>(null);
  const [checks, setChecks] = useState(0);

  useEffect(() => {
    api
      .simulation(token)
      .then((next) => {
        setStatus(next);
        setAllowed(true);
      })
      .catch((error: unknown) => {
        // The real event refuses, and older servers have never heard of it.
        if (error instanceof ApiError && [403, 404].includes(error.status))
          setAllowed(false);
      });
  }, [token, checks]);

  return {
    allowed,
    status,
    checkAgain: () => {
      setChecks((count) => count + 1);
    },
  };
};
