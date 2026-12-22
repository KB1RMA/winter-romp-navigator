import {
  Camera,
  type CameraProps,
  type CameraRef,
  Images,
  ImageSource,
  Layer,
  Map,
  type StyleSpecification,
} from '@maplibre/maplibre-react-native';
import { type ReactNode, type Ref, useMemo } from 'react';
import { useGlyphs } from '@/hooks/useGlyphs';
import { aerialPhoto, aerialPhotoWide, oneWayArrow } from '@/model/assets';
import { aerialCorners, trailBounds } from '@/model/trailMap';

const PADDING = { top: 90, right: 30, bottom: 110, left: 30 };

export const showAllTrails = (camera: CameraRef | null) =>
  camera?.fitBounds(trailBounds, { padding: PADDING, duration: 600 });

type Props = Pick<
  CameraProps,
  'trackUserLocation' | 'onTrackUserLocationChange'
> & {
  cameraRef?: Ref<CameraRef>;
  onPress?: () => void;
  /** Height of anything covering the bottom of the map. */
  covered?: number;
  /** Text needs the bundled font, so layers with labels wait for `labels`. */
  children: (labels: boolean) => ReactNode;
};

/** The aerial photo and camera every map screen shares. Works with no signal. */
export const BaseMap = ({
  cameraRef,
  onPress,
  covered = PADDING.bottom,
  children,
  ...camera
}: Props) => {
  const glyphs = useGlyphs();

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
          padding: { ...PADDING, bottom: covered },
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
          paint={{ 'raster-fade-duration': 0 }}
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
          paint={{ 'raster-fade-duration': 0 }}
        />
      </ImageSource>

      {children(glyphs !== null)}
    </Map>
  );
};
