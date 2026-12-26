import { useSyncExternalStore } from 'react';
import { addCrumbs, crumbsAlong, drivesOf } from '@/model/driven';
import { getDrivenState, subscribeToDriven } from '@/storage/drivenStore';
import { useMapData } from './useMapData';
import { useTracks } from './useTracks';

/** By trail id, the years it was driven: from drives, recorded tracks and marks. */
export const useDriven = () => {
  const { crumbs, marks } = useSyncExternalStore(
    subscribeToDriven,
    getDrivenState,
  );
  const tracks = useTracks();
  const { trails } = useMapData();
  const lines = trails.features.map(({ properties, geometry }) => ({
    id: properties.id,
    line: geometry.coordinates,
  }));
  const byYear = tracks.reduce<typeof crumbs>((years, { points }) => {
    const at = points.find((point) => point.at !== null)?.at;
    if (at === undefined || at === null) return years;
    const year = new Date(at).getFullYear();

    return {
      ...years,
      [year]: addCrumbs(years[year] ?? [], crumbsAlong(points)),
    };
  }, crumbs);

  return {
    drives: drivesOf(lines, byYear, marks),
    /** Whether there is anything recorded by driving to forget. */
    hasRecorded: Object.keys(crumbs).length > 0,
  };
};
