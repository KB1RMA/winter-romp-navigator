import { requireOptionalNativeModule } from 'expo';

export type DeviceLoad = {
  /** Memory this app uses, without the web view's own process. */
  appBytes: number | null;
  /** Memory the whole device has left. */
  freeBytes: number | null;
  heat: 'normal' | 'warm' | 'hot' | 'critical' | 'unknown';
};

const device = requireOptionalNativeModule<{ read: () => DeviceLoad }>(
  'DeviceLoad',
);

/** Null in a build without the module in `modules/device-load`. */
export const readDeviceLoad = () => device?.read() ?? null;
