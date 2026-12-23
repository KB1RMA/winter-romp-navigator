import {
  type CameraRef,
  GeoJSONSource,
  Layer,
  UserLocation,
} from '@maplibre/maplibre-react-native';
import type { Member, PublishedGroup } from '@romp/shared';
import type { Feature, FeatureCollection } from 'geojson';
import { type ReactNode, type Ref, useMemo } from 'react';
import { BaseMap, type MapGestures, visible } from '@/components/BaseMap';
import { SIMULATED_COLOR } from '@/components/ui';
import { useAppState } from '@/hooks/useAppState';
import { useLayout } from '@/hooks/useLayout';
import { formatAge } from '@/model/geo';
import { arrows, places, type TrailProperties, trails } from '@/model/trailMap';
import { settledArrows, settledTrailIds } from '@/model/trailNetwork';
import type { SavedTrack } from '@/model/scoutTrack';

/** Matches the font bundled in assets/glyphs. */
const FONT = ['Noto Sans Medium'];
const STALE_MS = 5 * 60_000;

const unlessSimulated = (
  color: string,
  simulated = SIMULATED_COLOR,
): ['case', ['boolean', ['get', 'simulated'], false], string, string] => [
  'case',
  ['boolean', ['get', 'simulated'], false],
  simulated,
  color,
];

const collection = (features: Feature[]): FeatureCollection => ({
  type: 'FeatureCollection',
  features,
});

export const groupFeatures = (groups: PublishedGroup[], now: number) =>
  collection(
    groups.map(({ id, name, tag, trucks, lat, lon, at, simulated }) => ({
      type: 'Feature' as const,
      id,
      properties: {
        simulated,
        trucks: String(trucks),
        label: [name, tag, formatAge(at, now)].filter(Boolean).join('\n'),
      },
      geometry: { type: 'Point' as const, coordinates: [lon, lat] },
    })),
  );

export const trackFeatures = (tracks: SavedTrack[]) =>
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

type Props = {
  cameraRef: Ref<CameraRef>;
  members: Member[];
  publishedGroups: PublishedGroup[];
  tracks: SavedTrack[];
  selectedTrailId: string | null;
  onSelectTrail: (trail: TrailProperties | null) => void;
  showUser: boolean;
  /** Keep the truck centered, and the map turned its way unless north is up. */
  following: boolean;
  onStopFollowing: () => void;
  now: number;
  gestures?: MapGestures;
  /**
   * For the driving view: bigger names that stay upright, and arrows only where
   * the whole trail runs one way, to match what the cards say.
   */
  driving?: boolean;
  /** Drawn on top of everything else. */
  children?: ReactNode;
};

export const TrailMap = ({
  cameraRef,
  members,
  publishedGroups,
  tracks,
  selectedTrailId,
  onSelectTrail,
  showUser,
  following,
  onStopFollowing,
  now,
  gestures,
  driving = false,
  children,
}: Props) => {
  const { layers, mapUp } = useAppState();
  const { tablet } = useLayout();
  const shown = visible(layers.trails);
  const nameSize = driving ? (tablet ? 22 : 17) : 12;
  const memberFeatures = useMemo(
    () =>
      collection(
        members.flatMap(({ id, name, simulated, position }) =>
          position
            ? [
                {
                  type: 'Feature' as const,
                  id,
                  properties: {
                    label: `${name}\n${formatAge(position.at, now)}`,
                    simulated,
                    stale: now - position.at > STALE_MS,
                  },
                  geometry: {
                    type: 'Point' as const,
                    coordinates: [position.lon, position.lat],
                  },
                },
              ]
            : [],
        ),
      ),
    [members, now],
  );

  const groups = useMemo(
    () => groupFeatures(publishedGroups, now),
    [publishedGroups, now],
  );
  const scouted = useMemo(() => trackFeatures(tracks), [tracks]);

  return (
    <BaseMap
      cameraRef={cameraRef}
      {...(gestures ? { gestures } : {})}
      onPress={() => {
        onSelectTrail(null);
      }}
      onTrackUserLocationChange={({ nativeEvent }) => {
        if (!nativeEvent.trackUserLocation) onStopFollowing();
      }}
      {...(following
        ? {
            trackUserLocation:
              mapUp === 'north' ? ('default' as const) : ('course' as const),
          }
        : {})}
    >
      {(labels) => (
        <>
          <GeoJSONSource
            id="trails"
            data={trails}
            onPress={(event) => {
              event.stopPropagation();
              onSelectTrail(
                (event.nativeEvent.features[0]?.properties as
                  TrailProperties | undefined) ?? null,
              );
            }}
          >
            <Layer
              id="trail-casing"
              type="line"
              layout={{ ...shown, 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': [
                  'case',
                  ['==', ['get', 'id'], selectedTrailId ?? ''],
                  '#FFFFFF',
                  '#10160F',
                ],
                'line-width': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  13,
                  4,
                  18,
                  12,
                ],
              }}
            />
            <Layer
              id="trail-line"
              type="line"
              layout={{ ...shown, 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': [
                  'case',
                  ['get', 'frozenOnly'],
                  '#B2EBF2',
                  [
                    'match',
                    ['get', 'difficulty'],
                    'easy',
                    '#37B24D',
                    'moderate',
                    '#339AF0',
                    'hard',
                    '#FF5252',
                    '#FFC078',
                  ],
                ],
                'line-opacity': ['case', ['get', 'unconfirmed'], 0.55, 1],
                'line-width': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  13,
                  2,
                  18,
                  7,
                ],
              }}
            />
            <Layer
              id="trail-one-way"
              type="symbol"
              minzoom={14}
              filter={
                driving
                  ? [
                      'all',
                      ['==', ['get', 'oneWay'], true],
                      ['in', ['get', 'id'], ['literal', settledTrailIds]],
                    ]
                  : ['==', ['get', 'oneWay'], true]
              }
              layout={{
                ...shown,
                'symbol-placement': 'line',
                'symbol-spacing': 70,
                'icon-image': 'one-way',
                'icon-size': 0.35,
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
                'icon-rotation-alignment': 'map',
              }}
            />
            {labels ? (
              <Layer
                id="trail-names"
                type="symbol"
                minzoom={14.5}
                // The driving view names the current trail on a card instead.
                filter={[
                  '!=',
                  ['get', 'id'],
                  (driving && selectedTrailId) || '',
                ]}
                layout={{
                  ...shown,
                  'text-field': ['get', 'name'],
                  'text-font': FONT,
                  'text-size': nameSize,
                  ...(driving
                    ? {
                        'symbol-placement': 'line' as const,
                        'symbol-spacing': 450,
                        // Text laid along a tilted, winding trail cannot be read.
                        'text-rotation-alignment': 'viewport' as const,
                        'text-pitch-alignment': 'viewport' as const,
                      }
                    : {
                        'symbol-placement': 'line-center' as const,
                        'text-offset': [0, -1] as [number, number],
                      }),
                }}
                paint={{
                  'text-color': '#FFFFFF',
                  'text-halo-color': '#10160F',
                  'text-halo-width': 1.5,
                }}
              />
            ) : null}
          </GeoJSONSource>

          <GeoJSONSource id="arrows" data={driving ? settledArrows : arrows}>
            <Layer
              id="arrows"
              type="symbol"
              minzoom={13.5}
              layout={{
                ...shown,
                'icon-image': 'one-way',
                'icon-size': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  13.5,
                  0.22,
                  16,
                  0.45,
                ],
                // The icon points east; bearings start at north.
                'icon-rotate': ['-', ['get', 'bearing'], 90],
                'icon-rotation-alignment': 'map',
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
              }}
            />
          </GeoJSONSource>

          <GeoJSONSource id="scouted" data={scouted}>
            <Layer
              id="scouted-line"
              type="line"
              paint={{
                'line-color': '#FFFFFF',
                'line-width': 4,
                'line-dasharray': [1.5, 1],
              }}
            />
          </GeoJSONSource>

          <GeoJSONSource id="places" data={places}>
            <Layer
              id="place-dots"
              type="circle"
              paint={{
                'circle-radius': 5,
                'circle-color': '#FFFFFF',
                'circle-stroke-color': '#10160F',
                'circle-stroke-width': 2,
              }}
            />
            {labels ? (
              <Layer
                id="place-names"
                type="symbol"
                minzoom={13.5}
                layout={{
                  'text-field': ['get', 'name'],
                  'text-font': FONT,
                  'text-size': nameSize,
                  'text-anchor': 'left',
                  'text-offset': [0.8, 0],
                  'text-optional': true,
                }}
                paint={{
                  'text-color': '#FFF3BF',
                  'text-halo-color': '#10160F',
                  'text-halo-width': 1.5,
                }}
              />
            ) : null}
          </GeoJSONSource>

          <GeoJSONSource id="groups" data={groups}>
            <Layer
              id="group-dots"
              type="circle"
              paint={{
                'circle-radius': 16,
                'circle-color': unlessSimulated('#1864AB'),
                'circle-stroke-color': '#FFFFFF',
                'circle-stroke-width': 2.5,
              }}
            />
            {labels ? (
              <Layer
                id="group-counts"
                type="symbol"
                layout={{
                  'text-field': ['get', 'trucks'],
                  'text-font': FONT,
                  'text-size': 15,
                  'text-allow-overlap': true,
                }}
                paint={{ 'text-color': '#FFFFFF' }}
              />
            ) : null}
            {labels ? (
              <Layer
                id="group-names"
                type="symbol"
                layout={{
                  'text-field': ['get', 'label'],
                  'text-font': FONT,
                  'text-size': 13,
                  'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
                  'text-radial-offset': 1.5,
                  'text-justify': 'auto',
                }}
                paint={{
                  'text-color': '#FFFFFF',
                  'text-halo-color': unlessSimulated('#1864AB'),
                  'text-halo-width': 2,
                }}
              />
            ) : null}
          </GeoJSONSource>

          <GeoJSONSource id="members" data={memberFeatures}>
            <Layer
              id="member-dots"
              type="circle"
              paint={{
                'circle-radius': 9,
                'circle-color': [
                  'case',
                  ['get', 'stale'],
                  '#868E96',
                  unlessSimulated('#D9480F'),
                ],
                // Old ones are gray like any other, so the ring still tells them apart.
                'circle-stroke-color': unlessSimulated('#FFFFFF', '#B197FC'),
                'circle-stroke-width': 2.5,
              }}
            />
            {labels ? (
              <Layer
                id="member-names"
                type="symbol"
                layout={{
                  'text-field': ['get', 'label'],
                  'text-font': FONT,
                  'text-size': 13,
                  // Names of trucks parked together move apart, or give way.
                  'text-variable-anchor': ['bottom', 'top', 'left', 'right'],
                  'text-radial-offset': 1,
                  'text-justify': 'auto',
                }}
                paint={{
                  'text-color': '#FFFFFF',
                  'text-halo-color': unlessSimulated('#7F2A09'),
                  'text-halo-width': 2,
                }}
              />
            ) : null}
          </GeoJSONSource>

          {showUser ? <UserLocation accuracy heading /> : null}
          {children}
        </>
      )}
    </BaseMap>
  );
};
