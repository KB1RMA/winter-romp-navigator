import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { toGpx } from '@/model/gpx';
import type { SavedTrack } from '@/model/scoutTrack';
import { getMapData } from '@/storage/mapStore';

const shareFile = async (name: string, contents: string) => {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(contents);
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/gpx+xml',
    UTI: 'com.topografix.gpx',
  });
};

export const shareTracks = (tracks: SavedTrack[]) =>
  shareFile('romp-scouting.gpx', toGpx(tracks));

export const shareTrailMap = () => {
  const { trails, places } = getMapData();

  return shareFile(
    'romp-trails.gpx',
    toGpx(
      trails.features.map(({ properties, geometry }) => ({
        ...properties,
        // Other apps can't show "disputed", so only settled directions are exported.
        oneWay: properties.direction === 'one-way',
        points: geometry.coordinates.map(([lon, lat]) => ({
          lon,
          lat,
          ele: null,
          at: null,
        })),
      })),
      places.features.map(({ properties, geometry }) => ({
        name: properties.name,
        notes: properties.notes,
        coordinates: geometry.coordinates,
      })),
    ),
  );
};
