import { KEPT_MS } from './store';

/** Far below R2's free 10 GB, and room for more than 2,500 photos. */
export const PHOTO_STORAGE_BYTES = 1_000_000_000;

/** Missing until the bucket exists. Everything but photos works without it. */
export type Photos = R2Bucket | undefined;

/** Read it through this: the generated type says the bucket is always there. */
export const photosOf = (env: { PHOTOS?: Photos }): Photos => env.PHOTOS;

export const photoKey = (reportId: string) => `reports/${reportId}.jpg`;

/** Photos go by their own age, so one left behind by a failure is found too. */
export const purgePhotos = async (
  photos: Photos,
  now = Date.now(),
  cursor?: string,
): Promise<void> => {
  if (!photos) return;
  const page = await photos.list(cursor ? { cursor } : {});
  const old = page.objects
    .filter(({ uploaded }) => uploaded.getTime() < now - KEPT_MS)
    .map(({ key }) => key);
  if (old.length > 0) await photos.delete(old);
  if (page.truncated) await purgePhotos(photos, now, page.cursor);
};
