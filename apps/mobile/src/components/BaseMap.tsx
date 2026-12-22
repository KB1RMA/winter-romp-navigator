import {
  Camera,
  type CameraProps,
  type CameraRef,
  Images,
  ImageSource,
  GeoJSONSource,
  Layer,
  Map,
  type StyleSpecification,
} from '@maplibre/maplibre-react-native';
import { type ReactNode, type Ref, useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGlyphs } from '@/hooks/useGlyphs';
import { useAppState } from '@/hooks/useAppState';
import {
  aerialPhoto,
  aerialPhotoWide,
  oneWayArrow,
  relief,
} from '@/model/assets';
import { contours, streams } from '@/model/terrain';
import { aerialCorners, trailBounds } from '@/model/trailMap';

/** Keeps the trails clear of the tab bar, notch and anything else over the map. */
export const useMapPadding = (covered = 0) => {
  const { top, bottom } = useSafeAreaInsets();

  return {
    // Leaves room for the group status under the notch.
    top: top + 52,
    right: 30,
    bottom: Math.max(bottom, covered) + 24,
    left: 30,
  };
};

export const showAllTrails = (
  camera: CameraRef | null,
  padding: ReturnType<typeof useMapPadding>,
) => camera?.fitBounds(trailBounds, { padding, duration: 600 });

/** Hides a layer without removing it: one added again later would cover the trails. */
export const visible = (shown: boolean) => ({
  visibility: shown ? ('visible' as const) : ('none' as const),
});

type Props = Pick<
  CameraProps,
  'trackUserLocation' | 'onTrackUserLocationChange'
> & {
  cameraRef?: Ref<CameraRef>;
  /** False while something else steers, so a stray glove cannot move the map. */
  movable?: boolean;
  onPress?: () => void;
  /** Height of anything covering the bottom of the map. */
  covered?: number;
  /** Text needs the bundled font, so layers with labels wait for `labels`. */
  children: (labels: boolean) => ReactNode;
};

/** The ground and camera every map screen shares. Works with no signal. */
export const BaseMap = ({
  cameraRef,
  movable = true,
  onPress,
  covered = 0,
  children,
  ...camera
}: Props) => {
  const glyphs = useGlyphs();
  const { layers } = useAppState();
  const terrain = layers.ground === 'terrain';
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
          paint: { 'background-color': '#3E4A3C' },
        },
      ],
    }),
    [glyphs],
  );

  if (glyphs === undefined) return null;

  return (
    <Map
      style={{ flex: 1 }}
      mapStyle={mapStyle}
      logo={false}
      attribution={false}
      dragPan={movable}
      touchZoom={movable}
      doubleTapZoom={movable}
      doubleTapHoldZoom={movable}
      touchRotate={movable}
      touchPitch={movable}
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
        minZoom={11}
        maxZoom={19}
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
            'raster-brightness-max': terrain ? 0.7 : 1,
          }}
        />
      </ImageSource>
      <ImageSource
        id="aerial"
        url={aerialPhoto}
        coordinates={aerialCorners.detail}
      >
        <Layer
          id="aerial"
          type="raster"
          layout={visible(!terrain)}
          paint={{ 'raster-fade-duration': 0 }}
        />
      </ImageSource>
      <ImageSource id="relief" url={relief} coordinates={aerialCorners.detail}>
        <Layer
          id="relief"
          type="raster"
          layout={visible(terrain)}
          paint={{ 'raster-fade-duration': 0 }}
        />
      </ImageSource>
      <GeoJSONSource id="contours" data={contours}>
        <Layer
          id="contours"
          type="line"
          layout={visible(layers.contours)}
          paint={{
            'line-color': '#FFE8CC',
            'line-opacity': ['case', ['get', 'index'], 0.8, 0.5],
            'line-width': ['case', ['get', 'index'], 2, 1],
          }}
        />
      </GeoJSONSource>
      <GeoJSONSource id="streams" data={streams}>
        <Layer
          id="streams-likely"
          type="line"
          filter={['==', ['get', 'source'], 'lidar']}
          layout={visible(layers.water)}
          paint={{
            'line-color': '#4DABF7',
            'line-width': 2,
            'line-dasharray': [2, 1.5],
          }}
        />
        <Layer
          id="streams-mapped"
          type="line"
          filter={['==', ['get', 'source'], 'usgs']}
          layout={visible(layers.water)}
          paint={{ 'line-color': '#228BE6', 'line-width': 3 }}
        />
      </GeoJSONSource>

      {children(glyphs !== null)}
    </Map>
  );
};
