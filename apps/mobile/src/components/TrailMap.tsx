import {
  type CameraRef,
  GeoJSONSource,
  Layer,
  UserLocation,
} from '@maplibre/maplibre-react-native';
import type { ReactNode, Ref } from 'react';
import { BaseMap, type MapGestures } from '@/components/BaseMap';
import { MapLayerList } from '@/components/MapLayerList';
import { useAppState } from '@/hooks/useAppState';
import { useLayout } from '@/hooks/useLayout';
import {
  flatLook,
  type MapMarks,
  markLayers,
  styledLook,
  switchedLayers,
  trailLayers,
} from '@/model/mapStyle';
import { markDirections } from '@/model/reliefScene';
import { places, type TrailProperties, trails } from '@/model/trailMap';
import { settledArrows, trailNetwork } from '@/model/trailNetwork';
import { resolveTrailStyle } from '@/model/trailStyle';

const markedTrails = markDirections(trails, trailNetwork.trails);

type Props = {
  cameraRef: Ref<CameraRef>;
  marks: MapMarks;
  selectedTrailId: string | null;
  onSelectTrail: (trail: TrailProperties | null) => void;
  /** Without it, tapping an obstacle does nothing. */
  onSelectObstacle?: (id: string) => void;
  showUser: boolean;
  /** Keep the truck centered, and the map turned its way unless north is up. */
  following: boolean;
  onStopFollowing: () => void;
  gestures?: MapGestures;
  /** For the driving view: bigger names that stay upright. */
  driving?: boolean;
  /** Drawn on top of everything else. */
  children?: ReactNode;
};

export const TrailMap = ({
  cameraRef,
  marks,
  selectedTrailId,
  onSelectTrail,
  onSelectObstacle,
  showUser,
  following,
  onStopFollowing,
  gestures,
  driving = false,
  children,
}: Props) => {
  const { layers, mapUp } = useAppState();
  const { tablet } = useLayout();
  const hidden = layers.trails ? [] : switchedLayers.trails;
  const style = resolveTrailStyle(layers.trailStyle);
  const look = styledLook(flatLook(driving, tablet), style);
  const forTrails = trailLayers({
    look,
    style,
    selectedTrailId,
    // The driving view names the current trail on a card instead.
    unnamedTrailId: driving ? selectedTrailId : null,
  });
  const above = markLayers(look);
  const from = (source: string) =>
    above.filter((layer) => 'source' in layer && layer.source === source);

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
            data={markedTrails}
            onPress={(event) => {
              event.stopPropagation();
              onSelectTrail(
                (event.nativeEvent.features[0]?.properties as
                  TrailProperties | undefined) ?? null,
              );
            }}
          >
            <MapLayerList
              layers={forTrails.filter(
                (layer) => 'source' in layer && layer.source === 'trails',
              )}
              labels={labels}
              hidden={hidden}
            />
          </GeoJSONSource>

          <GeoJSONSource id="arrows" data={settledArrows}>
            <MapLayerList
              layers={forTrails.filter(({ id }) => id === 'arrows')}
              labels={labels}
              hidden={hidden}
            />
          </GeoJSONSource>

          <GeoJSONSource id="scouted" data={marks.scouted}>
            <MapLayerList layers={from('scouted')} labels={labels} />
          </GeoJSONSource>

          <GeoJSONSource id="places" data={places}>
            <MapLayerList layers={from('places')} labels={labels} />
          </GeoJSONSource>

          <GeoJSONSource id="groups" data={marks.groups}>
            <MapLayerList layers={from('groups')} labels={labels} />
          </GeoJSONSource>

          <GeoJSONSource
            id="obstacles"
            data={marks.obstacles}
            {...(onSelectObstacle
              ? {
                  onPress: (event) => {
                    event.stopPropagation();
                    const id: unknown =
                      event.nativeEvent.features[0]?.properties?.id;
                    if (typeof id === 'string') onSelectObstacle(id);
                  },
                }
              : {})}
          >
            {/* A wider target than the dot, for gloves. */}
            <Layer
              id="obstacle-targets"
              type="circle"
              paint={{ 'circle-radius': 24, 'circle-opacity': 0 }}
            />
            <MapLayerList layers={from('obstacles')} labels={labels} />
          </GeoJSONSource>

          <GeoJSONSource id="trucks" data={marks.trucks}>
            <MapLayerList layers={from('trucks')} labels={labels} />
          </GeoJSONSource>

          {showUser ? <UserLocation accuracy heading /> : null}
          {children}
        </>
      )}
    </BaseMap>
  );
};
