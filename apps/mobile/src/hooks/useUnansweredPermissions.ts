import { useEffect, useState } from 'react';
import {
  type PermissionKind,
  unansweredPermissions,
} from '@/services/permissions';

/** What there is still to ask for, or null until the system has said. */
export const useUnansweredPermissions = () => {
  const [kinds, setKinds] = useState<PermissionKind[] | null>(null);
  useEffect(() => {
    unansweredPermissions()
      .then(setKinds)
      .catch((error: unknown) => {
        console.warn('Could not read permissions', error);
        setKinds([]);
      });
  }, []);

  return kinds;
};
