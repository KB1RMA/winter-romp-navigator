import { useEffect, useState } from 'react';
import {
  enableNotifications,
  notificationsAllowed,
  pushAvailable,
} from '@/services/push';

export const useNotifications = () => {
  // Assume they are on until we know better, so the prompt never flashes.
  const [allowed, setAllowed] = useState(true);
  useEffect(() => {
    if (pushAvailable)
      notificationsAllowed().then(setAllowed).catch(console.warn);
  }, []);

  const enable = async () => {
    await enableNotifications();
    setAllowed(true);
  };

  return { allowed, enable };
};
