import {
  type CameraRef,
  GeoJSONSource,
  Layer,
  UserLocation,
} from '@maplibre/maplibre-react-native';
import type { Ref } from 'react';
import { BaseMap, type MapGestures } from '@/components/BaseMap';
import { useAppState } from '@/hooks/useAppState';
import { changeColors, type YearMap } from '@/model/trailHistory';

const FONT = ['Noto Sans Medium'];

/** One year's trails, colored by what changed since the year before. */
export const HistoryMap = ({
  map,
  covered,
  cameraRef,
  gestures,
  showUser,
  following,
  onStopFollowing,
}: {
  map: YearMap;
  covered: number;
  cameraRef: Ref<CameraRef>;
  gestures: MapGestures;
  showUser: boolean;
  following: boolean;
  onStopFollowing: () => void;
}) => {
  const { mapUp } = useAppState();

  return (
    <BaseMap
      covered={covered}
      cameraRef={cameraRef}
      gestures={gestures}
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
          <GeoJSONSource id="year" data={map.trails}>
            <Layer
              id="year-casing"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': '#10160F',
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
              id="year-line"
              type="line"
              layout={{
                'line-cap': 'round',
                'line-join': 'round',
                // Changes draw on top of the trails they share ground with.
                'line-sort-key': [
                  'case',
                  ['==', ['get', 'change'], 'same'],
                  0,
                  1,
                ],
              }}
              paint={{
                'line-color': [
                  'match',
                  ['get', 'change'],
                  'new',
                  changeColors.new,
                  'rerouted',
                  changeColors.rerouted,
                  'renamed',
                  changeColors.renamed,
                  'split',
                  changeColors.split,
                  'dropped',
                  changeColors.dropped,
                  changeColors.same,
                ],
                'line-width': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  13,
                  ['case', ['==', ['get', 'change'], 'same'], 1.5, 3.5],
                  18,
                  8,
                ],
              }}
            />
            {labels ? (
              <Layer
                id="year-names"
                type="symbol"
                minzoom={14}
                layout={{
                  'symbol-placement': 'line-center',
                  'text-field': ['get', 'name'],
                  'text-font': FONT,
                  'text-size': 12,
                  'text-offset': [0, -1],
                }}
                paint={{
                  'text-color': '#FFFFFF',
                  'text-halo-color': '#10160F',
                  'text-halo-width': 1.5,
                }}
              />
            ) : null}
          </GeoJSONSource>
          {showUser ? <UserLocation accuracy heading /> : null}
        </>
      )}
    </BaseMap>
  );
};
