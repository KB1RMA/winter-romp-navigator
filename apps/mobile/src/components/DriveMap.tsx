import {
  type CameraRef,
  GeoJSONSource,
  Layer,
} from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { showAllTrails, useMapPadding } from '@/components/BaseMap';
import { TrailMap } from '@/components/TrailMap';
import { useLive } from '@/hooks/liveContext';
import { useAppState } from '@/hooks/useAppState';
import { useLayout } from '@/hooks/useLayout';
import type { Fix } from '@/model/trailMatch';

const PITCH = 55;
const ZOOM = { phone: 17, tablet: 17.4 };
/** Positions arrive about once a second, so the map glides from each to the next. */
const GLIDE_MS = 1_000;
/** Where the truck sits, from the top of the map. Low, to leave room for what is ahead. */
const TRUCK_Y = 0.74;

const TRUCK_COLOR = '#D9480F';
const OLD_COLOR = '#868E96';
const PUCK = 76;

type Props = {
  /** Whether to follow the truck, or show the whole event area. */
  following: boolean;
  fix: Fix | null;
  course: number | null;
  /** False once the position is too old or inaccurate to call current. */
  current: boolean;
  trailId: string | null;
  now: number;
  /** Made-up trucks in a practice drive. Null shows the real group. */
  practiceTrucks: { number: number; lon: number; lat: number }[] | null;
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

/** The map as seen from the driver's seat: tilted, turned the way the truck is going. */
export const DriveMap = ({
  following,
  fix,
  course,
  current,
  trailId,
  now,
  practiceTrucks,
}: Props) => {
  const cameraRef = useRef<CameraRef>(null);
  const { tablet, landscape } = useLayout();
  const padding = useMapPadding();
  const { session } = useAppState();
  const { group, publishedGroups } = useLive();
  const [height, setHeight] = useState(0);
  const { lon, lat } = fix ?? {};
  const steering = following && lon !== undefined && lat !== undefined;

  useEffect(() => {
    if (!steering || height === 0) return;
    cameraRef.current?.easeTo({
      center: [lon, lat],
      zoom: tablet ? ZOOM.tablet : ZOOM.phone,
      pitch: PITCH,
      ...(course === null ? {} : { bearing: course }),
      padding: {
        top: height * (2 * TRUCK_Y - 1),
        right: 0,
        bottom: 0,
        left: 0,
      },
      duration: GLIDE_MS,
      easing: 'linear',
    });
  }, [steering, lon, lat, course, height, tablet]);

  useEffect(() => {
    if (following || height === 0) return;
    // Flat and north up first: iOS fits the area to the tilt it starts from.
    if (lon !== undefined && lat !== undefined)
      cameraRef.current?.jumpTo({ center: [lon, lat], pitch: 0, bearing: 0 });
    showAllTrails(cameraRef.current, padding);
    // Only when the driver asks for it or the screen turns, so it never undoes
    // their own panning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [following, landscape, height]);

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
      style={{ flex: 1 }}
      onLayout={({ nativeEvent }) => {
        setHeight(nativeEvent.layout.height);
      }}
    >
      <TrailMap
        cameraRef={cameraRef}
        movable={!steering}
        driving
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
        onSelectTrail={() => undefined}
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
          style={[styles.puck, { top: height * TRUCK_Y - PUCK / 2 }]}
        >
          <Puck current={current} pointing={course !== null} />
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  puck: { position: 'absolute', alignSelf: 'center' },
});
