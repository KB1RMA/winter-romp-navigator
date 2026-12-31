import * as Application from 'expo-application';
import Constants from 'expo-constants';
import type { Commit } from '@/model/build';

/** Which build this is. app.config.js puts the commit in it. */
export const build = {
  version: Application.nativeApplicationVersion,
  number: Application.nativeBuildVersion,
  commit: (Constants.expoConfig?.extra?.['commit'] ?? null) as Commit | null,
};
