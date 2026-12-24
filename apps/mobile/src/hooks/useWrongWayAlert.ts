import { useEffect, useRef } from 'react';
import { useAppState } from '@/hooks/useAppState';
import { isAlertDue } from '@/model/wrongWay';
import { stopWarning, warn } from '@/services/warning';

const CHECK_MS = 1_000;

/** Warns, as chosen on this device, for as long as the truck is going the wrong way. */
export const useWrongWayAlert = (wrongWay: boolean) => {
  const { wrongWayAlert } = useAppState();
  const lastAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (!wrongWay || wrongWayAlert === 'off') return;

    const check = () => {
      const now = Date.now();
      if (!isAlertDue(wrongWay, lastAtRef.current, now)) return;
      lastAtRef.current = now;
      warn(wrongWayAlert === 'sound');
    };

    check();
    const timer = setInterval(check, CHECK_MS);

    return () => {
      clearInterval(timer);
      stopWarning();
    };
  }, [wrongWay, wrongWayAlert]);
};
