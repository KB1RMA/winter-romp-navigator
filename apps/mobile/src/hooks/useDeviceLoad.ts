import { useEffect, useState } from 'react';
import { type DeviceLoad, readDeviceLoad } from '@/services/deviceLoad';

const TICK_MS = 2_000;

/** Memory and heat, read every 2 seconds while `measuring`. */
export const useDeviceLoad = (measuring: boolean) => {
  const [load, setLoad] = useState<DeviceLoad | null>(null);

  useEffect(() => {
    if (!measuring) return;
    const timer = setInterval(() => {
      setLoad(readDeviceLoad());
    }, TICK_MS);

    return () => {
      clearInterval(timer);
    };
  }, [measuring]);

  return measuring ? load : null;
};
