import { PALETTE } from '@romp/shared';
import { useMapData } from '@/hooks/useMapData';
import {
  Camera,
  type CameraProps,
  type CameraRef,
  Images,
  ImageSource,
  GeoJSONSource,
  Layer,
  Map,
  RasterSource,
  type MapProps,
  type StyleSpecification,
} from '@maplibre/maplibre-react-native';
import { type ReactNode, type Ref, useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapLayerList } from '@/components/MapLayerList';
import { MapTilt } from '@/components/MapTilt';
import { useCloseUp } from '@/hooks/useCloseUp';
import { useGlyphs } from '@/hooks/useGlyphs';
import { usePhotoTiles } from '@/hooks/usePhotoTiles';
import { useTopEdge } from '@/hooks/useTopEdge';
import { useAppState } from '@/hooks/useAppState';
import {
  aerialPhotos,
  aerialPhotoWide,
  oneWayArrow,
  relief,
} from '@/model/assets';
import { MAX_ZOOM, MIN_ZOOM } from '@/model/driveView';
import {
  CLOSE_UP_ZOOM,
  photoYearOf,
  SHARP_YEAR,
  showsCloseUp,
} from '@/model/mapLayers';
import { switchedLayers, terrainLayers } from '@/model/mapStyle';
import { contours, streams } from '@/model/terrain';
import { groundBrightness, resolveTrailStyle } from '@/model/trailStyle';
import type { Bounds } from '@/model/mapData';
import { aerialCorners } from '@/model/trailMap';

/** Keeps the trails clear of the tab bar, notch and anything else over the map. */
export const useMapPadding = (covered = 0) => {
  const { bottom } = useSafeAreaInsets();
  const top = useTopEdge();

  return {
    // Leaves room for the group status at the top.
    top: top + 52,
    right: 30,
    bottom: Math.max(bottom, covered) + 24,
    left: 30,
  };
};

export const showAllTrails = (
  camera: CameraRef | null,
  trailBounds: Bounds,
  padding: ReturnType<typeof useMapPadding>,
) => camera?.fitBounds(trailBounds, { padding, duration: 600 });

/** Hides a layer without removing it: one added again later would cover the trails. */
export const visible = (shown: boolean) => ({
  visibility: shown ? ('visible' as const) : ('none' as const),
});

export type MapGestures = Pick<
  MapProps,
  'compass' | 'doubleTapZoom' | 'onRegionIsChanging' | 'onRegionDidChange'
>;

type Props = Pick<
  CameraProps,
  'trackUserLocation' | 'onTrackUserLocationChange'
> & {
  gestures?: MapGestures;
  cameraRef?: Ref<CameraRef>;
  onPress?: () => void;
  /** Height of anything covering the bottom of the map. */
  covered?: number;
  /** Text needs the bundled font, so layers with labels wait for `labels`. */
  children: (labels: boolean) => ReactNode;
};

/** The ground and camera every map screen shares. Works with no signal. */
export const BaseMap = ({
  cameraRef,
  gestures,
  onPress,
  covered = 0,
  children,
  ...camera
}: Props) => {
  const glyphs = useGlyphs();
  const photoTiles = usePhotoTiles();
  const { layers } = useAppState();
  const { trailBounds } = useMapData();
  const { closeUp } = useCloseUp();
  const closeUpShown = closeUp !== null && showsCloseUp(layers);
  const terrain = layers.ground === 'terrain';
  const photoYear = photoYearOf(layers);
  // Only the ground pictures dim, never anything drawn over them.
  const brightness =
    groundBrightness[resolveTrailStyle(layers.trailStyle).background];
  const padding = useMapPadding(covered);

  const mapStyle = useMemo<StyleSpecification>(
    () => ({
      version: 8,
      ...(glyphs ? { glyphs } : {}),
      sources: {},
      layers: [
        {
          id: 'background',
          type: 'background',
          paint: { 'background-color': PALETTE.mapBackground.light },
        },
      ],
    }),
    [glyphs],
  );

  // Layers stack in the order they arrive, so the tiles must be ready before the trails go on top.
  if (glyphs === undefined || photoTiles === undefined) return null;

  return (
    <MapTilt>
      <Map
        {...gestures}
        style={{ flex: 1 }}
        mapStyle={mapStyle}
        logo={false}
        attribution={false}
        compassPosition={{ top: 60, right: 12 }}
        onPress={() => {
          onPress?.();
        }}
      >
        <Camera
          {...camera}
          {...(cameraRef ? { ref: cameraRef } : {})}
          initialViewState={{
            bounds: trailBounds,
            padding,
          }}
          minZoom={MIN_ZOOM}
          maxZoom={closeUpShown ? CLOSE_UP_ZOOM : MAX_ZOOM}
        />
        <Images images={{ 'one-way': oneWayArrow }} />
        <ImageSource
          id="aerial-wide"
          url={aerialPhotoWide}
          coordinates={aerialCorners.wide}
        >
          <Layer
            id="aerial-wide"
            type="raster"
            paint={{
              'raster-fade-duration': 0,
              // Beyond the lidar, the photo fades back so the terrain stands out.
              'raster-saturation': terrain ? -0.85 : 0,
              'raster-brightness-max': (terrain ? 0.7 : 1) * brightness,
            }}
          />
        </ImageSource>
        {/* One picture at a time: each takes up to 64 MB once unpacked. */}
        <ImageSource
          id="ground"
          url={terrain ? relief : aerialPhotos[photoYear]}
          coordinates={aerialCorners.detail}
        >
          <Layer
            id="ground"
            type="raster"
            paint={{
              'raster-fade-duration': 0,
              'raster-brightness-max': brightness,
            }}
          />
        </ImageSource>
        {photoTiles ? (
          // Half the usual size, so they appear a zoom level sooner and stay sharp on a dense screen.
          <RasterSource id="sharp-photo" url={photoTiles} tileSize={256}>
            <Layer
              id="sharp-photo"
              type="raster"
              layout={visible(!terrain && photoYear === SHARP_YEAR)}
              paint={{
                'raster-fade-duration': 0,
                'raster-brightness-max': brightness,
              }}
            />
          </RasterSource>
        ) : null}
        {closeUp ? (
          <ImageSource
            id="close-up"
            url={closeUp.url}
            coordinates={closeUp.corners}
          >
            <Layer
              id="close-up"
              type="raster"
              // It can arrive after the trails, and must not cover them.
              beforeId="contours"
              layout={visible(closeUpShown)}
              paint={{
                'raster-fade-duration': 0,
                'raster-brightness-max': brightness,
              }}
            />
          </ImageSource>
        ) : null}
        <GeoJSONSource id="contours" data={contours}>
          <MapLayerList
            layers={terrainLayers.filter(({ id }) => id === 'contours')}
            labels={glyphs !== null}
            hidden={layers.contours ? [] : switchedLayers.contours}
          />
        </GeoJSONSource>
        <GeoJSONSource id="streams" data={streams}>
          <MapLayerList
            layers={terrainLayers.filter(({ id }) => id !== 'contours')}
            labels={glyphs !== null}
            hidden={layers.water ? [] : switchedLayers.water}
          />
        </GeoJSONSource>

        {children(glyphs !== null)}
      </Map>
    </MapTilt>
  );
};
