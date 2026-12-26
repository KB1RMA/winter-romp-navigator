import { cleanJpeg, PHOTO_MAX_BYTES, PHOTO_MAX_PIXELS } from '@romp/shared';

/**
 * Draws the picture again, small, which leaves behind where and when it was taken. Then only
 * what is needed to show it is kept, as the app does.
 */
export const shrinkPhoto = async (file: File) => {
  const picture = await createImageBitmap(file, {
    imageOrientation: 'from-image',
  });
  const scale = Math.min(
    1,
    PHOTO_MAX_PIXELS / Math.max(picture.width, picture.height),
  );
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas
    .getContext('2d')
    ?.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();

  const encode = (quality: number) =>
    new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', quality);
    });
  const sizes = await Promise.all([0.8, 0.6, 0.4].map(encode));
  const small = sizes.find((blob) => blob && blob.size <= PHOTO_MAX_BYTES);
  const clean =
    small && cleanJpeg(new Uint8Array(await small.arrayBuffer()))?.bytes;
  if (!clean) throw new Error('This photo cannot be used');

  return new Blob([new Uint8Array(clean)], { type: 'image/jpeg' });
};
