import { CloseUpPack } from '@romp/shared';
import { Directory, File, Paths } from 'expo-file-system';

// Beside the trail map, and kept for the same reason: there may be no signal at the clearing.
const directory = new Directory(Paths.document, 'close-up');
const indexFile = new File(directory, 'index.json');
const pictureFile = (id: number) =>
  new File(directory, `picture-${String(id)}.webp`);
const shapesFile = (id: number) =>
  new File(directory, `shapes-${String(id)}.json`);

/** The close-up on this device. Its files are named by id, so a new one never mixes with the last. */
type Saved = Pick<CloseUpPack, 'taken' | 'corners'> & {
  /** When it was saved, in epoch milliseconds. */
  id: number;
  /** The server's name for it, to ask for anything newer. */
  etag: string | null;
};

export type CloseUpState = {
  saved: Saved | null;
  syncing: boolean;
  /** Why the last try at getting it failed. */
  problem: string | null;
};

/** Losing this only means downloading it again. */
const load = (): Saved | null => {
  try {
    if (!indexFile.exists) return null;
    const saved = JSON.parse(indexFile.textSync()) as Saved;

    return pictureFile(saved.id).exists && shapesFile(saved.id).exists
      ? saved
      : null;
  } catch (error) {
    console.warn('Could not read the saved close-up', error);

    return null;
  }
};

let state: CloseUpState = { saved: load(), syncing: false, problem: null };
const listeners = new Set<() => void>();

const setState = (changes: Partial<CloseUpState>) => {
  state = { ...state, ...changes };
  listeners.forEach((listener) => {
    listener();
  });
};

export const getCloseUpState = () => state;

export const subscribeToCloseUp = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

export const setCloseUpStatus = (
  status: Partial<Pick<CloseUpState, 'syncing' | 'problem'>>,
) => {
  setState(status);
};

/** Where the flat map finds the picture. Worked out each time: iOS moves the folder when the app is updated. */
export const closeUpPictureUrl = ({ id }: Pick<Saved, 'id'>) =>
  pictureFile(id).uri;

const readSaved = async (fileOf: (id: number) => File) =>
  state.saved ? fileOf(state.saved.id).base64() : '';

/** The files as base64, for the 3D view. Empty without one. */
export const readCloseUpPicture = () => readSaved(pictureFile);
export const readCloseUpShapes = () => readSaved(shapesFile);

/** Deletes all but the close-up in use: the last one, or what a full disk cut short. */
const tidy = () => {
  const { saved } = state;
  const names = [
    indexFile,
    ...(saved ? [pictureFile(saved.id), shapesFile(saved.id)] : []),
  ].map(({ name }) => name);

  try {
    directory
      .list()
      .filter(({ name }) => !names.includes(name))
      .forEach((file) => {
        file.delete();
      });
  } catch (error) {
    console.warn('Could not delete what is left of a close-up', error);
  }
};

/** Keeps a close-up in place of the last one, once all of it is written. */
export const saveCloseUp = (text: string, etag: string | null) => {
  const pack = CloseUpPack.safeParse(JSON.parse(text));
  if (!pack.success)
    throw new Error(
      'This version of the app cannot read the extra 3D details. Update the app.',
    );
  const { picture, ...shapes } = pack.data;
  const saved: Saved = {
    id: Date.now(),
    taken: shapes.taken,
    corners: shapes.corners,
    etag,
  };
  directory.create({ intermediates: true, idempotent: true });

  try {
    pictureFile(saved.id).writeSync(picture, { encoding: 'base64' });
    shapesFile(saved.id).writeSync(JSON.stringify(shapes));
    // Last, and moved whole, so a close-up that stopped halfway is never shown.
    const arriving = new File(directory, 'arriving.json');
    arriving.create({ overwrite: true });
    arriving.writeSync(JSON.stringify(saved));
    arriving.moveSync(indexFile, { overwrite: true });
    setState({ saved });
  } finally {
    tidy();
  }
};

/** Takes it off this device, because it is no longer published. */
export const removeCloseUp = () => {
  setState({ saved: null });
  if (directory.exists) directory.delete();
};
