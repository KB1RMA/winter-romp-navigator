import { useMapData } from '@/hooks/useMapData';
import type { PublishedGroup } from '@romp/shared';
import type { Feature, FeatureCollection } from 'geojson';
import { useMemo } from 'react';
import { conditionStyles, OLD_COLOR } from '@/components/conditionStyles';
import { useLive } from '@/hooks/liveContext';
import { useAppState } from '@/hooks/useAppState';
import { useReports } from '@/hooks/useReports';
import { showsGroups } from '@/model/mapLayers';
import type { MapMarks } from '@/model/mapStyle';
import { type Obstacle, obstacleName } from '@/model/obstacles';
import {
  otherTrucks,
  practiceOthers,
  truckFeatures,
} from '@/model/reliefScene';
import { describeReport, freshness, minutesOld } from '@/model/reports';
import { describeGroupPosition } from '@/model/sharing';
import type { SavedTrack } from '@/model/scoutTrack';
import type { Network } from '@/model/network';

const collection = (features: Feature[]): FeatureCollection => ({
  type: 'FeatureCollection',
  features,
});

const groupFeatures = (groups: PublishedGroup[], now: number) =>
  collection(
    groups.map((group) => ({
      type: 'Feature' as const,
      id: group.id,
      properties: {
        simulated: group.simulated,
        rough: group.approximate === true,
        trucks: String(group.trucks),
        label: [group.name, group.tag, describeGroupPosition(group, now)]
          .filter(Boolean)
          .join('\n'),
      },
      geometry: {
        type: 'Point' as const,
        coordinates: [group.lon, group.lat],
      },
    })),
  );

const trackFeatures = (tracks: SavedTrack[]) =>
  collection(
    tracks
      .filter(({ points }) => points.length > 1)
      .map(({ id, points }) => ({
        type: 'Feature' as const,
        id,
        properties: {},
        geometry: {
          type: 'LineString' as const,
          coordinates: points.map(({ lon, lat }) => [lon, lat]),
        },
      })),
  );

/** What people last said about each obstacle. */
const obstacleFeatures = (
  network: Network,
  obstacles: Obstacle[],
  now: number,
) =>
  collection(
    obstacles.map((obstacle) => {
      const { id, point, onMap, reports } = obstacle;
      const [latest] = reports;
      const age = latest ? freshness(latest, now) : null;

      return {
        type: 'Feature' as const,
        id,
        properties: {
          id,
          reported: latest !== undefined,
          minutes: latest ? minutesOld(latest, now) : 0,
          freshness: age,
          color:
            latest && age !== 'old'
              ? conditionStyles[latest.condition].color
              : OLD_COLOR,
          label: latest
            ? [
                // The map already names its own places.
                ...(onMap ? [] : [obstacleName(network, obstacle)]),
                describeReport(latest, now),
              ].join('\n')
            : '',
        },
        geometry: { type: 'Point' as const, coordinates: point },
      };
    }),
  );

const NO_TRACKS: SavedTrack[] = [];

/** What every map shows on top of the trails, flat or 3D. */
export const useMapMarks = ({
  now,
  tracks = NO_TRACKS,
  practiceTrucks = null,
}: {
  now: number;
  tracks?: SavedTrack[];
  /** Made-up trucks in a practice drive, shown in place of the real group and others. */
  practiceTrucks?: { number: number; lon: number; lat: number }[] | null;
}): MapMarks => {
  const { session, layers } = useAppState();
  const othersShown = showsGroups(layers);
  const { group, publishedGroups } = useLive();
  const { obstacles } = useReports();
  const { network } = useMapData();

  const trucks = useMemo(
    () =>
      truckFeatures(
        practiceTrucks
          ? practiceOthers(practiceTrucks, now)
          : otherTrucks(
              (group?.members ?? []).filter(
                ({ id }) => id !== session?.memberId,
              ),
              now,
            ),
      ),
    [practiceTrucks, group, session, now],
  );
  // Your own group's members are already on the map one by one.
  const groups = useMemo(
    () =>
      groupFeatures(
        practiceTrucks || !othersShown
          ? []
          : publishedGroups.filter(({ id }) => id !== group?.id),
        now,
      ),
    [practiceTrucks, othersShown, publishedGroups, group, now],
  );
  const reported = useMemo(
    () => obstacleFeatures(network, obstacles, now),
    [network, obstacles, now],
  );
  const scouted = useMemo(() => trackFeatures(tracks), [tracks]);

  return { trucks, groups, obstacles: reported, scouted };
};
