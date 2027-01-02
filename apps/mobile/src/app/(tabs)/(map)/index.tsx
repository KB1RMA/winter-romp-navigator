import { TOUCH_TARGET } from '@romp/shared';
import { useMapData } from '@/hooks/useMapData';
import type { CameraRef } from '@maplibre/maplibre-react-native';
import {
  router,
  useIsFocused,
  useLocalSearchParams,
  usePathname,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { changeLayers, changeMapUp } from '@/actions/mapActions';
import {
  startSharing,
  stopRecording,
  stopSharing,
} from '@/actions/locationActions';
import { showAllTrails, useMapPadding } from '@/components/BaseMap';
import { CornerCompass, MapCompass } from '@/components/Compass';
import { GpsStats } from '@/components/GpsStats';
import { Icon } from '@/components/Icon';
import { KeepScreenOn } from '@/components/KeepScreenOn';
import { LayerPicker } from '@/components/LayerPicker';
import { MapFrame } from '@/components/MapFrame';
import { useMapMarks } from '@/components/mapMarks';
import { ObstacleSheet } from '@/components/ObstacleSheet';
import { ReliefMap } from '@/components/ReliefMap';
import { RoundButton } from '@/components/RoundButton';
import { OldMapBanner } from '@/components/OldMapBanner';
import { SimulationBanner } from '@/components/SimulationBanner';
import { TabHeader } from '@/components/TabHeader';
import { TrailMap } from '@/components/TrailMap';
import { TrailSheet } from '@/components/TrailSheet';
import { UnfinishedReport } from '@/components/UnfinishedReport';
import {
  Body,
  Button,
  Card,
  colors,
  pressedStyle,
  ripple,
  showError,
} from '@/components/ui';
import { useLive } from '@/hooks/liveContext';
import { useBackCloses } from '@/hooks/useBackCloses';
import { useAppState } from '@/hooks/useAppState';
import { useLayout } from '@/hooks/useLayout';
import { useMapCompass } from '@/hooks/useMapCompass';
import { useNow } from '@/hooks/useNow';
import { useSharingProblem } from '@/hooks/useSharingProblem';
import { useReports } from '@/hooks/useReports';
import { useTopEdge } from '@/hooks/useTopEdge';
import { useTracks } from '@/hooks/useTracks';
import { headingLetters } from '@/model/driveView';
import { boundsAround } from '@/model/geo';
import { describePosition } from '@/model/sharing';
import { type ReliefCamera } from '@/model/reliefScene';
import type { TrailProperties } from '@/model/trailMap';

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const topEdge = useTopEdge();
  const { tablet, controls } = useLayout();
  const mapPadding = useMapPadding();
  const cameraRef = useRef<CameraRef>(null);
  const {
    session,
    sharingUntil,
    recordingId,
    layers,
    mapUp,
    speedStats,
    gpsStats,
    demoMode,
  } = useAppState();
  const { group, connected, simulating } = useLive();
  const threeD = Boolean(layers.threeD);
  // The driving view has a 3D map of its own, and two at once could run the device short of memory.
  const focused = useIsFocused();
  const pathname = usePathname();
  const [underDrive, setUnderDrive] = useState(false);
  if (!underDrive && pathname === '/drive') setUnderDrive(true);
  if (underDrive && focused) setUnderDrive(false);
  /** The way the flat map faces, for the compass when the driving view switches back to it. */
  const flatBearingRef = useRef(0);
  /** Where the map showing now is looking, so the other one can start there. */
  const sightRef = useRef<ReliefCamera | null>(null);
  const [start, setStart] = useState<ReliefCamera | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [target, setTarget] = useState<{
    center: [number, number];
    at: number;
  } | null>(null);
  const [restarts, setRestarts] = useState(0);
  const [northings, setNorthings] = useState(0);
  const tracks = useTracks();
  const { builtAt, trails, trailBounds } = useMapData();
  const now = useNow();
  const marks = useMapMarks({ now, tracks });
  const [showLayers, setShowLayers] = useState(false);
  const [showGroup, setShowGroup] = useState(false);
  /** Measured, since an upright phone's panel is as tall as what is in it. */
  const [overlayHeight, setOverlayHeight] = useState(0);
  /** Where the GPS stats are below the top of the banners, so the 3D stats clear them. */
  const [gpsPlace, setGpsPlace] = useState({ y: 0, height: 0 });
  const {
    following,
    showUser,
    truck,
    follow,
    stopFollowing,
    compass,
    onRegionIsChanging,
  } = useMapCompass(cameraRef);
  // By id, so that a new map's direction and warnings show at once.
  const [trailId, setTrailId] = useState<string | null>(null);
  const trail =
    trails.features.find(({ properties }) => properties.id === trailId)
      ?.properties ?? null;

  const { find, points } = useReports();
  const [obstacleId, setObstacleId] = useState<string | null>(null);
  const obstacle = obstacleId ? find(obstacleId) : null;

  const others = (group?.members ?? []).filter(
    ({ id }) => id !== session?.memberId,
  );
  const sharing = others.flatMap(({ id, name, position }) =>
    position ? [{ id, name, position }] : [],
  );

  const sharingForReal = others.filter(
    ({ position, simulated }) => position && !simulated,
  ).length;

  const { north, tilt } = compass;
  useEffect(() => {
    if (threeD) return;
    north.setValue(-flatBearingRef.current);
    tilt.setValue(0);
  }, [threeD, north, tilt]);

  /** Remembers where the map was looking, since the 3D one is built again on the way back. */
  const openDrive = (practice?: string) => {
    setStart(sightRef.current);
    setFocusId(null);
    setNorthings(0);
    router.push({
      pathname: '/drive',
      params: practice ? { practice } : {},
    });
  };

  const flyTo = (center: [number, number]) => {
    stopFollowing();
    if (threeD) setTarget({ center, at: (target?.at ?? 0) + 1 });
    else cameraRef.current?.easeTo({ center, zoom: 16 });
  };

  /** Swaps the ground under the same controls, looking at the same spot. */
  const switchView = async (focus: string | null = null) => {
    const sight = sightRef.current;

    if (threeD) {
      if (sight) cameraRef.current?.jumpTo({ ...sight, pitch: 0 });
      compass.north.setValue(-(sight?.bearing ?? 0));
      compass.tilt.setValue(0);
    } else {
      setStart(sight);
      setFocusId(focus);
      setTarget(null);
      setRestarts(0);
      setNorthings(0);
    }

    await changeLayers({ threeD: !threeD });
  };

  const selectTrail = (selected: TrailProperties | null) => {
    setTrailId(selected?.id ?? null);
    setObstacleId(null);
    setShowLayers(false);
    setShowGroup(false);
  };

  // A trail or point of interest picked in the list, to show here.
  const {
    trail: askedFor,
    view: askedView,
    poi: askedPoi,
  } = useLocalSearchParams<{
    trail?: string;
    view?: '3d';
    poi?: string;
  }>();
  const [shown, setShown] = useState<string>();
  const asked = askedFor
    ? trails.features.find(({ properties }) => properties.id === askedFor)
    : undefined;

  if (askedFor !== shown) {
    setShown(askedFor);
    if (asked) selectTrail(asked.properties);
  }

  const [shownPoi, setShownPoi] = useState<string>();
  const askedPoint = points.find(({ placeId }) => placeId === askedPoi);

  const selectObstacle = (id: string) => {
    setObstacleId(id);
    setTrailId(null);
    setShowLayers(false);
    setShowGroup(false);
  };

  if (askedPoi !== shownPoi) {
    setShownPoi(askedPoi);
    if (askedPoint) selectObstacle(askedPoint.id);
  }

  const showAsked = useEffectEvent(() => {
    const line = asked?.geometry.coordinates;
    const middle = line?.[Math.floor(line.length / 2)];
    router.setParams({ trail: undefined, view: undefined, poi: undefined });
    if (askedPoint) flyTo(askedPoint.point);
    if (!asked || !line || !middle) return;

    if (askedView === '3d') {
      stopFollowing();

      if (threeD) {
        setFocusId(asked.properties.id);
        setRestarts(restarts + 1);
      } else switchView(asked.properties.id).catch(showError);
    } else if (threeD) flyTo(middle);
    else {
      stopFollowing();
      // The whole trail, in the part of the map the panel leaves open.
      cameraRef.current?.fitBounds(boundsAround(line, 150), {
        padding:
          controls === 'overlay'
            ? { ...mapPadding, bottom: insets.bottom + overlayHeight + 24 }
            : mapPadding,
        duration: 600,
      });
    }
  });

  useEffect(() => {
    if (!askedFor && !askedPoi) return undefined;
    // Long enough for the map to be back and its panel measured.
    const timer = setTimeout(() => {
      showAsked();
    }, 400);

    return () => {
      clearTimeout(timer);
    };
  }, [askedFor, askedPoi]);

  // A docked panel takes map away, so it only opens when asked for.
  const docked = controls !== 'overlay';
  const groupOpen = docked && showGroup && Boolean(group);
  const panelOpen =
    !docked || showLayers || groupOpen || Boolean(trail) || Boolean(obstacle);

  useBackCloses(
    showLayers || groupOpen || Boolean(trail) || Boolean(obstacle),
    () => {
      // The layer picker lies over a selected trail, so it closes first.
      if (showLayers) setShowLayers(false);
      else selectTrail(null);
    },
  );

  const unfinishedReport =
    obstacle || trail ? null : <UnfinishedReport now={now} />;
  const stopRecordingButton = recordingId ? (
    <Button
      label="Stop recording track"
      onPress={stopRecording}
      kind="danger"
    />
  ) : null;
  const stopSharingButton =
    session && sharingUntil ? (
      <Button
        label="Stop sharing my location"
        onPress={stopSharing}
        kind="danger"
      />
    ) : null;

  const problem = useSharingProblem(now);

  const status = group ? (
    <>
      <View
        style={[
          styles.dot,
          { backgroundColor: connected ? '#2B8A3E' : '#E67700' },
        ]}
      />
      {/* A long name gives way, never what follows it. */}
      <Text style={[styles.statusText, styles.statusName]} numberOfLines={1}>
        {group.name}
      </Text>
      <Text style={styles.statusText}>
        ·{' '}
        {connected
          ? (problem?.short ?? `${sharingForReal} sharing`)
          : 'reconnecting'}
      </Text>
    </>
  ) : null;

  /** An upright phone's panel that someone opened, which moves the buttons into a row above it. */
  const overlayOpen = !docked && Boolean(trail || obstacle || showLayers);

  /** A phone on its side has no height for a compass between the header and the buttons. */
  const sideways = controls === 'beside' && !tablet;
  /** As small as the compass, until a finger is on it. */
  const sphereSize = tablet ? 68 : 52;
  const grownSphereSize = tablet ? 96 : 76;
  /** Keeps the banners clear of whichever is in the corner, even while the sphere is grown. */
  const cornerWidth = threeD ? grownSphereSize + 20 : 72;
  const headed = headingLetters(compass.course, compass.current);
  const compassProps = {
    ...compass,
    onChange: async () => {
      const toNorth = mapUp === 'heading';
      await compass.onChange();
      if (threeD && toNorth) setNorthings((count) => count + 1);
    },
  };

  const bannersTop =
    topEdge + (group ? (docked ? 64 : 52) : 8) + (simulating ? 48 : 0);

  /** A phone on its side is too low for both stats below each other. */
  const statsBeside = gpsStats && sideways && !panelOpen;

  /** What the buttons and panels cover, so the 3D land is centered in what is left. */
  const covered = {
    top: topEdge + (group || simulating ? 56 : 0),
    right: insets.right + (overlayOpen ? 0 : tablet ? 80 : 60),
    bottom: overlayOpen ? insets.bottom + overlayHeight : 0,
    left: controls === 'beside' && panelOpen ? 0 : insets.left,
  };

  return (
    <>
      <TabHeader overMap />
      {/* The map looks the same in dark mode, so the clock over it must not turn light.
          Beside an open panel, the clock is over that instead. */}
      {focused && !(controls === 'beside' && panelOpen) ? (
        <StatusBar style="dark" />
      ) : null}
      {tablet || sharingUntil || recordingId ? <KeepScreenOn /> : null}
      <MapFrame
        open={overlayOpen}
        onCover={setOverlayHeight}
        map={
          <>
            <TrailMap
              // A fresh map fits the trails to the new shape after rotating, or after they arrive.
              key={`${controls}-${String(builtAt)}`}
              cameraRef={cameraRef}
              marks={marks}
              selectedTrailId={trail?.id ?? null}
              onSelectTrail={selectTrail}
              onSelectObstacle={selectObstacle}
              showUser={showUser}
              gestures={{
                compass: false,
                onRegionIsChanging: (event) => {
                  // The flat map under the 3D one must not turn the compass.
                  if (!threeD) onRegionIsChanging(event);
                },
                onRegionDidChange: ({ nativeEvent }) => {
                  const { center, zoom, bearing } = nativeEvent;
                  flatBearingRef.current = bearing;
                  if (!threeD) sightRef.current = { center, zoom, bearing };
                },
              }}
              following={following}
              onStopFollowing={stopFollowing}
            />
            {/* Over the flat map, which keeps its place and shows until the hills are built. */}
            {threeD && !underDrive ? (
              <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
                <ReliefMap
                  seamless
                  view={
                    following
                      ? {
                          kind: 'follow',
                          northUp: mapUp === 'north',
                          trailId: null,
                          truck,
                        }
                      : focusId
                        ? { kind: 'trail', trailId: focusId }
                        : { kind: 'area' }
                  }
                  own={showUser ? truck : null}
                  marks={marks}
                  selectedTrailId={trail?.id ?? null}
                  measuring={speedStats}
                  statsTop={
                    gpsStats
                      ? bannersTop +
                        gpsPlace.y +
                        (statsBeside ? 0 : gpsPlace.height + 8)
                      : null
                  }
                  statsBeside={statsBeside}
                  covered={covered}
                  restarts={restarts}
                  northings={northings}
                  sphere={{
                    top: topEdge + 10,
                    right: insets.right + 12,
                    size: sphereSize,
                    grownSize: grownSphereSize,
                    course: compass.current ? compass.course : null,
                    status: `${headed ? `Heading ${headed}` : 'Heading unknown'}. ${
                      mapUp === 'north'
                        ? 'Set to north up'
                        : 'Set to heading up'
                    }.`,
                    pressHint:
                      mapUp === 'north'
                        ? 'Press to turn the map with the truck.'
                        : 'Press to keep north at the top.',
                  }}
                  onSpherePress={() => {
                    changeMapUp(mapUp === 'north' ? 'heading' : 'north').catch(
                      showError,
                    );
                    compassProps.onChange().catch(showError);
                  }}
                  start={start}
                  target={target}
                  onStopFollowing={stopFollowing}
                  onSight={(camera) => {
                    sightRef.current = camera;
                  }}
                  onTurn={(bearing, pitch) => {
                    compass.north.setValue(-bearing);
                    compass.tilt.setValue(pitch);
                  }}
                  onTap={({ trailId, obstacleId: tapped }) => {
                    if (tapped) selectObstacle(tapped);
                    else
                      selectTrail(
                        trails.features.find(
                          ({ properties }) => properties.id === trailId,
                        )?.properties ?? null,
                      );
                  }}
                />
              </View>
            ) : null}
            {group && docked ? (
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Shows who in your group is sharing"
                accessibilityState={{ expanded: groupOpen }}
                onPress={() => {
                  setShowGroup(!showGroup);
                  setShowLayers(false);
                  setTrailId(null);
                  setObstacleId(null);
                }}
                android_ripple={ripple}
                style={({ pressed }) => [
                  styles.status,
                  styles.statusButton,
                  { top: topEdge + 8 },
                  pressed && pressedStyle,
                ]}
              >
                {status}
                <Icon
                  name={groupOpen ? 'chevronUp' : 'chevronDown'}
                  size={18}
                  color={colors.accent}
                />
              </Pressable>
            ) : group ? (
              <View
                style={[styles.status, { top: topEdge + 8 }]}
                pointerEvents="none"
              >
                {status}
              </View>
            ) : null}
            <SimulationBanner
              top={topEdge + (group ? (docked ? 64 : 52) : 8)}
            />
            <View
              pointerEvents="none"
              style={[styles.banners, { top: bannersTop }]}
            >
              <View
                style={{
                  paddingHorizontal: cornerWidth + (threeD ? insets.right : 0),
                }}
              >
                <OldMapBanner />
              </View>
              {gpsStats && focused ? (
                <View
                  style={[
                    { paddingLeft: covered.left + 10 },
                    statsBeside
                      ? { width: '50%', paddingRight: 8 }
                      : // Clear of the compass and the round buttons.
                        {
                          paddingRight:
                            insets.right +
                            Math.max(cornerWidth, tablet ? 90 : 72),
                        },
                  ]}
                  onLayout={({ nativeEvent }) => {
                    const { y, height } = nativeEvent.layout;
                    setGpsPlace({
                      y: Math.round(y),
                      height: Math.round(height),
                    });
                  }}
                >
                  <GpsStats />
                </View>
              ) : null}
            </View>
            {/* The 3D map draws a sphere there instead. */}
            {sideways || threeD ? null : <CornerCompass {...compassProps} />}
          </>
        }
        tools={
          <>
            {sideways && !threeD ? <MapCompass {...compassProps} /> : null}
            <RoundButton
              icon="car"
              label="Driving view"
              onPress={() => {
                openDrive();
              }}
            />
            <RoundButton
              icon="flag"
              label="Report what the trail is like here"
              report
              onPress={() => {
                router.push('/report/new');
              }}
            />
            <RoundButton
              icon="layers"
              label="Map layers and 3D view"
              selected={showLayers}
              onPress={() => {
                setShowLayers(!showLayers);
                setShowGroup(false);
              }}
            />
            <RoundButton
              icon="area"
              label="Show all trails"
              onPress={() => {
                stopFollowing();

                if (threeD) {
                  setFocusId(null);
                  setRestarts(restarts + 1);
                } else
                  showAllTrails(cameraRef.current, trailBounds, mapPadding);
              }}
            />
            <RoundButton
              icon="navigate"
              label="Follow my location"
              selected={following}
              onPress={async () => {
                if (following) stopFollowing();
                else await follow();
              }}
            />
          </>
        }
        pinned={
          <>
            {builtAt === null ? (
              <Card title="No trail map yet">
                <Body>
                  The photos show the ground, not where you may drive.
                </Body>
                <Button
                  label="Get the trail map"
                  onPress={() => {
                    router.push('/get-map');
                  }}
                />
              </Card>
            ) : null}
            {unfinishedReport}
            {stopRecordingButton}
            {stopSharingButton}
          </>
        }
        panel={
          panelOpen ? (
            <>
              {showLayers ? (
                <LayerPicker
                  view={{
                    threeD,
                    onSwitch: () => {
                      switchView().catch(showError);
                    },
                  }}
                />
              ) : null}
              {docked ? null : unfinishedReport}
              {obstacle ? (
                <ObstacleSheet obstacle={obstacle} now={now} />
              ) : null}
              {trail ? (
                <>
                  <TrailSheet trail={trail} />
                  <View style={styles.trailActions}>
                    <View style={styles.trailAction}>
                      <Button
                        label="Details"
                        onPress={() => {
                          router.push({
                            pathname: '/trail/[id]',
                            params: { id: trail.id },
                          });
                        }}
                      />
                    </View>
                    {threeD ? null : (
                      <View style={styles.trailAction}>
                        <Button
                          label="See in 3D"
                          kind="secondary"
                          onPress={() => switchView(trail.id)}
                        />
                      </View>
                    )}
                    {demoMode && threeD ? (
                      <View style={styles.trailAction}>
                        <Button
                          label="3D drive"
                          kind="secondary"
                          onPress={() => {
                            router.push({
                              pathname: '/relief',
                              params: { practice: trail.id },
                            });
                          }}
                        />
                      </View>
                    ) : null}
                    {demoMode ? (
                      <View style={styles.trailAction}>
                        <Button
                          label="Practice"
                          kind="secondary"
                          onPress={() => {
                            openDrive(trail.id);
                          }}
                        />
                      </View>
                    ) : null}
                  </View>
                </>
              ) : null}
              {groupOpen ? (
                <Card title="Your group">
                  {sharing.length === 0 ? (
                    <Body muted>Nobody else is sharing right now.</Body>
                  ) : null}
                  {sharing.map(({ id, name, position }) => (
                    <Button
                      key={id}
                      label={`${name} · ${describePosition(position, now)}`}
                      kind="secondary"
                      onPress={() => {
                        flyTo([position.lon, position.lat]);
                      }}
                    />
                  ))}
                </Card>
              ) : null}
              {docked ? null : stopRecordingButton}
              {docked ? null : stopSharingButton}
              {session && !sharingUntil ? (
                <Button
                  label="Share my location with my group"
                  onPress={startSharing}
                />
              ) : null}
            </>
          ) : null
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  banners: { position: 'absolute', left: 0, right: 0, gap: 8 },
  status: {
    position: 'absolute',
    // Clear of the compass in the corner.
    maxWidth: '60%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  statusButton: {
    minHeight: TOUCH_TARGET,
    borderRadius: 24,
    overflow: 'hidden',
  },
  // A button that cannot fit its label on this row moves to the next, never breaking a word.
  trailActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  trailAction: { flexGrow: 1 },
  statusText: { fontSize: 15, fontWeight: '600', color: colors.text },
  statusName: { flexShrink: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
