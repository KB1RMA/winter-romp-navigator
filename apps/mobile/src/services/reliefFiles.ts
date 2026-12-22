import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import {
  aerialPhotos,
  aerialPhotoWide,
  glyphRanges,
  oneWayArrow,
  relief,
  reliefHeights,
  reliefWorker,
} from '@/model/assets';
import type { ReliefFile } from '@/model/reliefScene';

const files: Record<ReliefFile, number> = {
  heights: reliefHeights,
  worker: reliefWorker,
  terrain: relief,
  'photo-2023': aerialPhotos['2023'],
  'photo-2021': aerialPhotos['2021'],
  'photo-2018': aerialPhotos['2018'],
  'photo-2015': aerialPhotos['2015'],
  'photo-2011': aerialPhotos['2011'],
  'photo-wide': aerialPhotoWide,
  'one-way': oneWayArrow,
  'glyphs/0-255': glyphRanges['0-255'],
  'glyphs/8192-8447': glyphRanges['8192-8447'],
};

/** A bundled file as base64 text. Unknown names give nothing, so the web view can only read what is listed here. */
export const readBundled = async (name: string) => {
  if (!Object.hasOwn(files, name)) return '';
  const asset = Asset.fromModule(files[name as ReliefFile]);
  const { localUri, uri } = await asset.downloadAsync();

  return new File(localUri ?? uri).base64();
};
