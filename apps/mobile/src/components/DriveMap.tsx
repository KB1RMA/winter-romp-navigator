import {
  type CameraRef,
  GeoJSONSource,
  Layer,
} from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import {
  type MapGestures,
  showAllTrails,
  useMapPadding,
} from '@/components/BaseMap';
import { TrailMap } from '@/components/TrailMap';
import { useLive } from '@/hooks/liveContext';
import { useAppState } from '@/hooks/useAppState';
import { useLayout } from '@/hooks/useLayout';
import { angleOnScreen, type DriveView, type MapUp } from '@/model/driveView';
import type { Fix } from '@/model/trailMatch';

/** Positions arrive about once a second, so the map glides from each to the next. */
const GLIDE_MS = 1_000;
/** Where the truck sits, from the top of the map. Low, to leave room for what is ahead. North up, that can be any way. */
const TRUCK_Y = { heading: 0.74, north: 0.54 };

const TRUCK_COLOR = '#D9480F';
const OLD_COLOR = '#868E96';
const PUCK = 76;

type Props = {
  mode: DriveView['mode'];
  zoom: number;
  up: MapUp;
  pitch: number;
  /** Whether someone moved the whole-area view, so it must stay as it is. */
  adjusted: boolean;
  /** Whether the camera follows the truck right now. Not while someone is touching the map. */
  steering: boolean;
  /** Tells `useDriveView` about fingers on the map. */
  touches: ViewProps;
  onSight: NonNullable<MapGestures['onRegionIsChanging']>;
  fix: Fix | null;
  course: number | null;
  /** False once the position is too old or inaccurate to call current. */
  current: boolean;
  trailId: string | null;
  now: number;
  /** Made-up trucks in a practice drive. Null shows the real group. */
  practiceTrucks: { number: number; lon: number; lat: number }[] | null;
  /** A tap on the map or a trail, not a drag. */
  onTap: () => void;
};

/** The truck, drawn over the map because the map moves under it. Gray once its position is not current. */
const Puck = ({
  current,
  pointing,
}: {
  current: boolean;
  pointing: boolean;
}) => (
  <Svg width={PUCK} height={PUCK} viewBox="0 0 76 76">
    <Circle cx={38} cy={38} r={34} fill="#FFFFFF" fillOpacity={0.35} />
    {pointing ? (
      <Path
        d="M38 8 L60 62 L38 50 L16 62 Z"
        fill={current ? TRUCK_COLOR : OLD_COLOR}
        stroke="#FFFFFF"
        strokeWidth={5}
        strokeLinejoin="round"
      />
    ) : (
      <Circle
        cx={38}
        cy={38}
        r={17}
        fill={current ? TRUCK_COLOR : OLD_COLOR}
        stroke="#FFFFFF"
        strokeWidth={5}
      />
    )}
  </Svg>
);

/** The map as seen from the driver's seat, turned the way the truck is going unless north is up. */
export const DriveMap = ({
  mode,
  zoom,
  up,
  pitch,
  adjusted,
  steering,
  touches,
  onSight,
  fix,
  course,
  current,
  trailId,
  now,
  practiceTrucks,
  onTap,
}: Props) => {
  const cameraRef = useRef<CameraRef>(null);
  const { landscape } = useLayout();
  const padding = useMapPadding();
  const { session } = useAppState();
  const { group, publishedGroups } = useLive();
  const [height, setHeight] = useState(0);
  const { lon, lat } = fix ?? {};
  const area = mode === 'area';
  const truckY = TRUCK_Y[up];
  const bearing = up === 'north' ? 0 : course;
  // An old course could be wrong by any amount.
  const pointing = course !== null && current;

  useEffect(() => {
    if (!steering || lon === undefined || lat === undefined || height === 0)
      return;
    cameraRef.current?.easeTo({
      center: [lon, lat],
      zoom,
      pitch,
      ...(bearing === null ? {} : { bearing }),
      padding: {
        top: height * (2 * truckY - 1),
        right: 0,
        bottom: 0,
        left: 0,
      },
      duration: GLIDE_MS,
      easing: 'linear',
    });
  }, [steering, lon, lat, bearing, height, zoom, pitch, truckY]);

  useEffect(() => {
    if (!area || adjusted || height === 0) return;
    // Flat and north up first: iOS fits the area to the tilt it starts from.
    if (lon !== undefined && lat !== undefined)
      cameraRef.current?.jumpTo({ center: [lon, lat], pitch: 0, bearing: 0 });
    showAllTrails(cameraRef.current, padding);
    // Only when the driver asks for it or the screen turns, so it never undoes
    // their own panning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area, landscape, height]);

  const truck = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features:
        lon === undefined || lat === undefined
          ? []
          : [
              {
                type: 'Feature' as const,
                properties: {},
                geometry: { type: 'Point' as const, coordinates: [lon, lat] },
              },
            ],
    }),
    [lon, lat],
  );

  return (
    <View
      {...touches}
      style={{ flex: 1 }}
      onLayout={({ nativeEvent }) => {
        setHeight(nativeEvent.layout.height);
      }}
    >
      <TrailMap
        cameraRef={cameraRef}
        driving
        gestures={{
          // The driving view has its own.
          compass: false,
          // It would fight the camera, which is back on the truck by the second tap.
          doubleTapZoom: mode !== 'following',
          onRegionIsChanging: onSight,
        }}
        members={
          practiceTrucks?.map(({ number, lon, lat }) => ({
            id: `practice-${String(number)}`,
            name: `Practice ${String(number)}`,
            truck: '',
            leader: false,
            simulated: true,
            position: {
              lon,
              lat,
              accuracy: null,
              heading: null,
              speed: null,
              at: now,
              source: 'app' as const,
            },
          })) ??
          (group?.members ?? []).filter(({ id }) => id !== session?.memberId)
        }
        publishedGroups={
          practiceTrucks
            ? []
            : publishedGroups.filter(({ id }) => id !== group?.id)
        }
        tracks={[]}
        selectedTrailId={trailId}
        onSelectTrail={onTap}
        showUser={false}
        following={false}
        onStopFollowing={() => undefined}
        now={now}
      >
        {steering ? null : (
          <GeoJSONSource id="truck" data={truck}>
            <Layer
              id="truck"
              type="circle"
              paint={{
                'circle-radius': 13,
                'circle-color': current ? TRUCK_COLOR : OLD_COLOR,
                'circle-stroke-color': '#FFFFFF',
                'circle-stroke-width': 4,
              }}
            />
          </GeoJSONSource>
        )}
      </TrailMap>
      {steering ? (
        <View
          pointerEvents="none"
          style={[
            styles.puck,
            {
              top: height * truckY - PUCK / 2,
              transform: [
                {
                  rotate: `${String(
                    up === 'north' && pointing
                      ? angleOnScreen(course, { bearing: 0, pitch })
                      : 0,
                  )}deg`,
                },
              ],
            },
          ]}
        >
          <Puck current={current} pointing={pointing} />
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  puck: { position: 'absolute', alignSelf: 'center' },
});
