import { Asset } from 'expo-asset';
import { aerialTiles } from '@/model/assets';

/** Where the map engine finds the bundled tiles. It reads only the parts it draws. */
export const photoTilesUrl = async () => {
  const { localUri, uri } = await Asset.fromModule(aerialTiles).downloadAsync();

  return `pmtiles://${localUri ?? uri}`;
};
