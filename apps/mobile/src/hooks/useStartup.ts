import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { resumeLocation } from '@/services/location';
import { refreshPushToken } from '@/services/push';
import { accountReady } from '@/storage/accountState';
import { ready } from '@/storage/appState';

/** True once saved state is loaded. Picks up sharing or recording that was running before. */
export const useStartup = () => {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    Promise.all([ready, accountReady])
      .then(async () => {
        setLoaded(true);
        await Promise.all([resumeLocation(), refreshPushToken()]);
      })
      .catch((error: unknown) => {
        console.warn('Startup did not finish', error);
      });
  }, []);

  // Android only lets the location service be changed while the app is on screen.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      resumeLocation().catch((error: unknown) => {
        console.warn('Could not resume location updates', error);
      });
    });

    return () => {
      subscription.remove();
    };
  }, []);

  return loaded;
};
