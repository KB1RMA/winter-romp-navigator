import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { enableNotifications, pushAvailable } from './push';

export type PermissionKind = 'location' | 'notifications' | 'camera';

type Status = { granted: boolean; canAskAgain: boolean };

const PERMISSIONS: Record<
  PermissionKind,
  { status: () => Promise<Status>; request: () => Promise<unknown> }
> = {
  location: {
    status: Location.getForegroundPermissionsAsync,
    // "While using" only: see `requestLocation`.
    request: Location.requestForegroundPermissionsAsync,
  },
  notifications: {
    status: Notifications.getPermissionsAsync,
    request: enableNotifications,
  },
  camera: {
    status: ImagePicker.getCameraPermissionsAsync,
    request: ImagePicker.requestCameraPermissionsAsync,
  },
};

const KINDS: PermissionKind[] = [
  'location',
  ...(pushAvailable ? (['notifications'] as const) : []),
  'camera',
];

/** The permissions this device can still be asked for, in the order to ask. */
export const unansweredPermissions = async () => {
  const statuses = await Promise.all(
    KINDS.map((kind) => PERMISSIONS[kind].status()),
  );

  return KINDS.filter(
    (_, index) => !statuses[index]?.granted && statuses[index]?.canAskAgain,
  );
};

/** Shows the system's prompt. Saying no is an answer too, so nothing is thrown for it. */
export const askPermission = async (kind: PermissionKind) => {
  await PERMISSIONS[kind].request().catch((error: unknown) => {
    console.warn(`No ${kind} permission`, error);
  });
};
