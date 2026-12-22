import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { noReports, type ReportState } from '@/model/reports';

const KEY = 'romp-reports';
const REPORTER_KEY = 'reporter-key';

let state = noReports;
const listeners = new Set<() => void>();

const notify = () => {
  listeners.forEach((listener) => {
    listener();
  });
};

/** Resolves once loaded, or if that fails: the map must work without reports. */
export const reportsReady: Promise<void> = AsyncStorage.getItem(KEY)
  .then((saved) => {
    state = {
      ...state,
      ...(saved ? (JSON.parse(saved) as Partial<ReportState>) : {}),
    };
    notify();
  })
  .catch((error: unknown) => {
    console.warn('Could not load reports', error);
  });

export const getReportState = () => state;

/** Waits for what was saved, so an early change cannot overwrite it. */
export const changeReports = async (
  change: (current: ReportState) => ReportState,
) => {
  await reportsReady;
  state = change(state);
  notify();
  await AsyncStorage.setItem(KEY, JSON.stringify(state));
};

export const subscribeToReports = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

const createReporterKey = async () => {
  const saved = await SecureStore.getItemAsync(REPORTER_KEY);
  if (saved) return saved;
  const key = [...Crypto.getRandomBytes(32)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  await SecureStore.setItemAsync(REPORTER_KEY, key);

  return key;
};

let reporterKey: Promise<string> | null = null;

/** Proves which reports came from this device. Random, and tied to nothing else about it. */
export const getReporterKey = () => {
  reporterKey ??= createReporterKey().catch((error: unknown) => {
    reporterKey = null;
    throw error;
  });

  return reporterKey;
};
