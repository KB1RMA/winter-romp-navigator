import {
  cleanJpeg,
  type CleanPhoto,
  PHOTO_MAX_BYTES,
  PHOTO_MAX_PIXELS,
} from '@romp/shared';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/** Not the cache, which the system may empty while there is no signal. */
const folder = () => {
  const directory = new Directory(Paths.document, 'report-photos');
  directory.create({ intermediates: true, idempotent: true });

  return directory;
};

/** The path changes when the app updates, so only the id is ever saved. */
export const photoFile = (reportId: string) =>
  new File(folder(), `${reportId}.jpg`);

const discard = (uri: string) => {
  const file = new File(uri);
  if (file.exists) file.delete();
};

type Size = { width: number; height: number };

/** Smaller and rougher until it is small enough to send with a weak signal. */
const ATTEMPTS = [
  { longest: PHOTO_MAX_PIXELS, compress: 0.55 },
  { longest: 1024, compress: 0.5 },
  { longest: 800, compress: 0.4 },
];

/** Draws the picture again, which leaves its metadata behind, then strips whatever is left. */
const shrink = async (
  uri: string,
  { width, height }: Size,
  [attempt, ...rest]: typeof ATTEMPTS,
): Promise<CleanPhoto> => {
  if (!attempt) throw new Error('This photo could not be made small enough.');
  const scale = Math.min(1, attempt.longest / Math.max(width, height));
  const drawn = await ImageManipulator.manipulate(uri)
    // Only one side, so a photo reported as turned is never stretched.
    .resize(
      width >= height
        ? { width: Math.floor(width * scale) }
        : { height: Math.floor(height * scale) },
    )
    .renderAsync();
  const saved = await drawn.saveAsync({
    format: SaveFormat.JPEG,
    compress: attempt.compress,
  });
  const photo = cleanJpeg(await new File(saved.uri).bytes());
  discard(saved.uri);
  if (!photo) throw new Error('This photo could not be read.');
  const fits =
    photo.bytes.length <= PHOTO_MAX_BYTES &&
    Math.max(photo.width, photo.height) <= PHOTO_MAX_PIXELS;

  return fits ? photo : shrink(uri, { width, height }, rest);
};

/** Saves a small copy with no metadata. False if they did not pick one. */
const keep = async (
  reportId: string,
  result: ImagePicker.ImagePickerResult,
) => {
  const [asset] = result.assets ?? [];
  if (!asset) return false;

  try {
    const { bytes } = await shrink(asset.uri, asset, ATTEMPTS);
    await photoFile(reportId).write(bytes);
  } finally {
    // The picker leaves a full-size copy behind, location and all.
    discard(asset.uri);
  }

  return true;
};

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  exif: false,
  quality: 1,
};

export const takePhoto = async (reportId: string) => {
  const { granted } = await ImagePicker.requestCameraPermissionsAsync();
  if (!granted)
    throw new Error(
      "Allow camera access for No Whining in this device's settings.",
    );

  const result = await ImagePicker.launchCameraAsync(OPTIONS).catch(
    (error: unknown) => {
      throw new Error(
        'The camera could not be opened. You can choose a photo instead.',
        { cause: error },
      );
    },
  );

  return keep(reportId, result);
};

/** Needs no permission: the system shows the photos, and passes on only the one picked. */
export const choosePhoto = async (reportId: string) =>
  keep(reportId, await ImagePicker.launchImageLibraryAsync(OPTIONS));

/** Android may close the app while the camera is open. This picks up what it took. */
export const recoverPhoto = async (reportId: string) => {
  const result = await ImagePicker.getPendingResultAsync();

  return result && 'assets' in result ? keep(reportId, result) : false;
};

export const deletePhoto = (reportId: string) => {
  discard(photoFile(reportId).uri);
};

/** For an organizer to look at. In the cache, because it should not stay on the device. */
export const flaggedPhotoFile = (reportId: string) =>
  new File(Paths.cache, `flagged-${reportId}.jpg`);
