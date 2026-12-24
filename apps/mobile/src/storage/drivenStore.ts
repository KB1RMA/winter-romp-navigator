/** Where this phone has driven. It never leaves the device. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addCrumbs, type Crumb, type Marks } from '@/model/driven';

export type DrivenState = {
  crumbs: Record<number, Crumb[]>;
  marks: Marks;
};

const KEY = 'romp-driven';
const empty: DrivenState = { crumbs: {}, marks: {} };

let state = empty;
const listeners = new Set<() => void>();

const notify = () => {
  listeners.forEach((listener) => {
    listener();
  });
};

const ready: Promise<void> = AsyncStorage.getItem(KEY)
  .then((saved) => {
    if (saved) state = { ...empty, ...(JSON.parse(saved) as DrivenState) };
    notify();
  })
  .catch((error: unknown) => {
    console.warn('Could not load the drive history', error);
  });

const save = async (next: DrivenState) => {
  state = next;
  notify();
  await AsyncStorage.setItem(KEY, JSON.stringify(state));
};

export const getDrivenState = () => state;

export const subscribeToDriven = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

/** Writes only when the crumbs cover ground that was not already known. */
export const saveCrumbs = async (year: number, crumbs: Crumb[]) => {
  await ready;
  const known = state.crumbs[year] ?? [];
  const next = addCrumbs(known, crumbs);
  if (next !== known)
    await save({ ...state, crumbs: { ...state.crumbs, [year]: next } });
};

export const saveMark = async (
  trailId: string,
  year: number,
  driven: boolean,
) => {
  await ready;
  const others = (state.marks[trailId] ?? []).filter((other) => other !== year);
  await save({
    ...state,
    marks: {
      ...state.marks,
      [trailId]: driven ? [...others, year] : others,
    },
  });
};

export const clearCrumbs = async () => {
  await ready;
  await save({ ...state, crumbs: {} });
};
