import AsyncStorage from '@react-native-async-storage/async-storage';
import type { MemberDetails, Position } from '@romp/shared';
import type { MapUp } from '@/model/driveView';
import { defaultLayers, type MapLayers } from '@/model/mapLayers';
import type { WrongWayAlert } from '@/model/wrongWay';

export type Session = { code: string; memberId: string; token: string };

/** A request to join a group nearby, until a member answers it. */
export type SavedJoinRequest = {
  groupId: string;
  groupName: string;
  /** Becomes the membership token once a member lets this person in. */
  token: string;
  status: 'pending' | 'declined' | 'expired';
};

export type AppState = {
  profile: MemberDetails;
  session: Session | null;
  /** They were shown the vehicle screen after signing in, so they are not asked again. */
  vehicleAsked: boolean;
  joinRequest: SavedJoinRequest | null;
  /** When location sharing switches itself off, or null while it is off. */
  sharingUntil: number | null;
  /**
   * The group that may still show where this device was, because it could not be told that
   * sharing stopped. Kept until it has been.
   */
  positionToClear: Session | null;
  /** Id of the track being recorded, if any. */
  recordingId: string | null;
  lastSent: Position | null;
  /** When this phone last had a position good enough to share, while sharing. */
  usableFixAt: number | null;
  layers: MapLayers;
  /** Which way is up on the driving map. */
  mapUp: MapUp;
  /** How to warn when driving a one-way trail the wrong way. */
  wrongWayAlert: WrongWayAlert;
  /** Whether the 3D view shows frames, memory and heat. For testing the app itself. */
  speedStats: boolean;
  /** Whether maps show how good this device's positions are, and the battery. For testing the app itself. */
  gpsStats: boolean;
  /** When they accepted the terms, before posting anything others can see. */
  termsAcceptedAt: number | null;
  /** They have read the warning about the driving view. */
  driveNoticeSeen: boolean;
  /** They have been through the permission screens shown on first launch. */
  setupDone: boolean;
  /** Public ids of groups this person reported, which they no longer see. */
  hiddenGroups: string[];
  /** Offers what runs on made-up positions: practice drives and starting a simulation. */
  demoMode: boolean;
};

const KEY = 'romp-state';
const initial: AppState = {
  profile: { name: '', truck: '' },
  session: null,
  vehicleAsked: false,
  joinRequest: null,
  sharingUntil: null,
  positionToClear: null,
  recordingId: null,
  lastSent: null,
  usableFixAt: null,
  layers: defaultLayers,
  mapUp: 'heading',
  wrongWayAlert: 'sound',
  speedStats: false,
  gpsStats: false,
  termsAcceptedAt: null,
  driveNoticeSeen: false,
  setupDone: false,
  hiddenGroups: [],
  demoMode: false,
};

let state = initial;
const listeners = new Set<() => void>();

const notify = () => {
  listeners.forEach((listener) => {
    listener();
  });
};

/** Resolves once saved state is loaded. The background task may start without any screen open. */
export const ready: Promise<void> = AsyncStorage.getItem(KEY)
  .then((saved) => {
    state = {
      ...initial,
      ...(saved ? (JSON.parse(saved) as Partial<AppState>) : {}),
    };
    notify();
  })
  .catch((error: unknown) => {
    console.warn('Could not load saved state', error);
  });

export const getState = () => state;

export const setState = async (changes: Partial<AppState>) => {
  state = { ...state, ...changes };
  notify();
  await AsyncStorage.setItem(KEY, JSON.stringify(state));
};

export const subscribeToState = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};
