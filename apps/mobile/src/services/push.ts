import type { PushDevice } from '@romp/shared';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { accountReady, getAccountState } from '@/storage/accountState';
import { accountApi } from './accountApi';

Notifications.setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
});

/** Needs a real device, and on Android the Firebase file, which app.config.js names. */
export const pushAvailable =
  Device.isDevice &&
  (Platform.OS === 'ios' ||
    Boolean(Constants.expoConfig?.android?.googleServicesFile));

/**
 * Announcements name this channel, and Android shows one that does not exist without a banner.
 * Before Android 13 nobody has to turn notifications on, so launching the app must create it too.
 */
const prepareChannel = () =>
  Notifications.setNotificationChannelAsync('announcements', {
    name: 'Event announcements',
    importance: Notifications.AndroidImportance.HIGH,
  });

const thisDevice = async (): Promise<PushDevice> => {
  if (Platform.OS === 'android') await prepareChannel();

  const issued = await Notifications.getDevicePushTokenAsync();
  // Only web tokens are anything but text.
  const token = issued.data as string;
  if (Platform.OS !== 'ios') return { platform: 'android', token };
  const environment =
    await Application.getIosPushNotificationServiceEnvironmentAsync();

  return { platform: 'ios', token, sandbox: environment === 'development' };
};

const register = async () => {
  await accountReady;
  const { token } = getAccountState();
  // A device registered before a sign-in ended still gets announcements.
  if (token) await accountApi.claimDevice(token, await thisDevice());
};

export const notificationsAllowed = async () =>
  (await Notifications.getPermissionsAsync()).granted;

export const enableNotifications = async () => {
  // Android 13 and later only ask once there is a channel.
  if (Platform.OS === 'android') await prepareChannel();

  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted)
    throw new Error(
      "Turn on notifications for No Whining in this device's settings.",
    );
  await register();
};

/** Tokens can change, so re-register on launch if notifications are already allowed. */
export const refreshPushToken = async () => {
  if (pushAvailable && (await notificationsAllowed())) await register();
};

/** Android puts what the server sent in the content, and iOS leaves it in the trigger. */
const isAccessRequest = ({ request }: Notifications.Notification) => {
  const { content, trigger } = request;
  const sent = trigger && 'payload' in trigger ? trigger.payload : content.data;

  return (sent?.topic ?? content.data?.topic) === 'access-request';
};

/** Calls when a notice that someone asked to join arrives while the app is open. */
export const onAccessRequestReceived = (received: () => void) => {
  const subscription = Notifications.addNotificationReceivedListener(
    (notification) => {
      if (isAccessRequest(notification)) received();
    },
  );

  return () => {
    subscription.remove();
  };
};

/** Calls when such a notice is tapped, including the tap that opened the app. */
export const onAccessRequestOpened = (opened: () => void) => {
  const handle = (response: Notifications.NotificationResponse | null) => {
    if (!response || !isAccessRequest(response.notification)) return;
    Notifications.clearLastNotificationResponse();
    opened();
  };

  handle(Notifications.getLastNotificationResponse());
  const subscription =
    Notifications.addNotificationResponseReceivedListener(handle);

  return () => {
    subscription.remove();
  };
};
