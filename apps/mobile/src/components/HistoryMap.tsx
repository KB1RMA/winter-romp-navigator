import {
  type CameraRef,
  GeoJSONSource,
  UserLocation,
} from '@maplibre/maplibre-react-native';
import type { Ref } from 'react';
import { BaseMap, type MapGestures } from '@/components/BaseMap';
import { MapLayerList } from '@/components/MapLayerList';
import { useAppState } from '@/hooks/useAppState';
import { historyLayers } from '@/model/mapStyle';
import type { YearMap } from '@/model/trailHistory';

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
            <MapLayerList layers={historyLayers} labels={labels} />
          </GeoJSONSource>
          {showUser ? <UserLocation accuracy heading /> : null}
        </>
      )}
    </BaseMap>
  );
};
