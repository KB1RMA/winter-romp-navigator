import type { CameraRef } from '@maplibre/maplibre-react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { changeLayers } from '@/actions/mapActions';
import {
  startSharing,
  stopRecording,
  stopSharing,
} from '@/actions/locationActions';
import { showAllTrails, useMapPadding } from '@/components/BaseMap';
import { CornerCompass } from '@/components/Compass';
import { KeepScreenOn } from '@/components/KeepScreenOn';
import { LayerPicker } from '@/components/LayerPicker';
import { MapFrame } from '@/components/MapFrame';
import { obstacleFeatures, ObstacleLayer } from '@/components/ObstacleLayer';
import { ObstacleSheet } from '@/components/ObstacleSheet';
import { ReliefMap } from '@/components/ReliefMap';
import { RoundButton } from '@/components/RoundButton';
import { SimulationBanner } from '@/components/SimulationBanner';
import { groupFeatures, trackFeatures, TrailMap } from '@/components/TrailMap';
import { TrailSheet } from '@/components/TrailSheet';
import { UnfinishedReport } from '@/components/UnfinishedReport';
import { Body, Button, Card, colors, showError } from '@/components/ui';
import { useLive } from '@/hooks/liveContext';
import { useAppState } from '@/hooks/useAppState';
import { useLayout } from '@/hooks/useLayout';
import { useMapCompass } from '@/hooks/useMapCompass';
import { useNow } from '@/hooks/useNow';
import { useReports } from '@/hooks/useReports';
import { useTracks } from '@/hooks/useTracks';
import { formatAge } from '@/model/geo';
import {
  DEFAULT_HILL_SCALE,
  otherTrucks,
  type ReliefCamera,
} from '@/model/reliefScene';
import { type TrailProperties, trails } from '@/model/trailMap';

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const { tablet, controls } = useLayout();
  const mapPadding = useMapPadding();
  const cameraRef = useRef<CameraRef>(null);
  const { session, sharingUntil, recordingId, layers, mapUp } = useAppState();
  const { group, connected, publishedGroups, simulating } = useLive();
  const threeD = Boolean(layers.threeD);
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
  const hillScale = layers.hillScale ?? DEFAULT_HILL_SCALE;
  const [measuring, setMeasuring] = useState(false);
  const tracks = useTracks();
  const now = useNow();
  const [showLayers, setShowLayers] = useState(false);
  const [showGroup, setShowGroup] = useState(false);
  const {
    following,
    showUser,
    truck,
    follow,
    stopFollowing,
    compass,
    onRegionIsChanging,
  } = useMapCompass(cameraRef);
  const [trail, setTrail] = useState<TrailProperties | null>(null);

  const { obstacles, find } = useReports();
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
    setTrail(selected);
    setObstacleId(null);
    setShowLayers(false);
    setShowGroup(false);
  };

  const selectObstacle = (id: string) => {
    setObstacleId(id);
    setTrail(null);
    setShowLayers(false);
    setShowGroup(false);
  };

  const shownGroups = publishedGroups.filter(({ id }) => id !== group?.id);

  // A docked panel takes map away, so it only opens when asked for.
  const docked = controls !== 'overlay';
  const groupOpen = docked && showGroup && Boolean(group);
  const panelOpen =
    !docked || showLayers || groupOpen || Boolean(trail) || Boolean(obstacle);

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

  const status = group ? (
    <>
      <View
        style={[
          styles.dot,
          { backgroundColor: connected ? '#2B8A3E' : '#E67700' },
        ]}
      />
      <Text style={styles.statusText}>
        {group.name} ·{' '}
        {connected ? `${sharingForReal} sharing` : 'reconnecting'}
      </Text>
    </>
  ) : null;

  /** What the buttons and panels cover, so the 3D land is centered in what is left. */
  const covered = {
    top: insets.top + (group || simulating ? 56 : 0),
    right: insets.right + (tablet ? 80 : 60),
    bottom:
      docked || !(trail || obstacle || showLayers) ? 0 : insets.bottom + 210,
    left: controls === 'beside' && panelOpen ? 0 : insets.left,
  };

  return (
    <>
      {tablet || sharingUntil || recordingId ? <KeepScreenOn /> : null}
      <MapFrame
        map={
          <>
            <TrailMap
              // A fresh map fits the trails to the new shape after rotating.
              key={controls}
              cameraRef={cameraRef}
              members={others}
              // Its members are already on the map one by one.
              publishedGroups={shownGroups}
              tracks={tracks}
              selectedTrailId={trail?.id ?? null}
              onSelectTrail={selectTrail}
              showUser={showUser}
              gestures={{
                compass: false,
                onRegionIsChanging: (event) => {
                  // The flat map under the 3D one must not turn the compass.
                  if (!threeD) onRegionIsChanging(event);
                },
                onRegionDidChange: ({ nativeEvent }) => {
                  const { center, zoom, bearing } = nativeEvent;
                  if (!threeD) sightRef.current = { center, zoom, bearing };
                },
              }}
              following={following}
              onStopFollowing={stopFollowing}
              now={now}
            >
              <ObstacleLayer
                obstacles={obstacles}
                now={now}
                onSelect={selectObstacle}
              />
            </TrailMap>
            {/* Over the flat map, which keeps its place and shows until the hills are built. */}
            {threeD ? (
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
                  others={otherTrucks(others, now)}
                  marks={{
                    obstacles: obstacleFeatures(obstacles, now),
                    groups: groupFeatures(shownGroups, now),
                    tracks: trackFeatures(tracks),
                  }}
                  selectedTrailId={trail?.id ?? null}
                  hillScale={hillScale}
                  measuring={measuring}
                  covered={covered}
                  restarts={restarts}
                  northings={northings}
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
                  setTrail(null);
                  setObstacleId(null);
                }}
                style={({ pressed }) => [
                  styles.status,
                  styles.statusButton,
                  { top: insets.top + 8 },
                  pressed && { opacity: 0.7 },
                ]}
              >
                {status}
                <Ionicons
                  name={groupOpen ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={colors.forest}
                />
              </Pressable>
            ) : group ? (
              <View
                style={[styles.status, { top: insets.top + 8 }]}
                pointerEvents="none"
              >
                {status}
              </View>
            ) : null}
            <SimulationBanner
              top={insets.top + (group ? (docked ? 64 : 52) : 8)}
            />
            <CornerCompass
              {...compass}
              onChange={async () => {
                const toNorth = mapUp === 'heading';
                await compass.onChange();
                if (threeD && toNorth) setNorthings((count) => count + 1);
              }}
            />
          </>
        }
        tools={
          <>
            <RoundButton
              icon="car-sport"
              label="Driving view"
              onPress={() => {
                router.push('/drive');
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
              icon="time-outline"
              label="Trail history by year"
              onPress={() => {
                router.push('/history');
              }}
            />
            <RoundButton
              icon="scan"
              label="Show all trails"
              onPress={() => {
                stopFollowing();

                if (threeD) {
                  setFocusId(null);
                  setRestarts(restarts + 1);
                } else showAllTrails(cameraRef.current, mapPadding);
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
                    relief: {
                      hills: hillScale,
                      onHills: (scale) => {
                        changeLayers({ hillScale: scale }).catch(showError);
                      },
                      measuring,
                      onMeasure: () => {
                        setMeasuring(!measuring);
                      },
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
                  {threeD ? (
                    <Button
                      label="Practice this trail in 3D"
                      kind="secondary"
                      onPress={() => {
                        router.push({
                          pathname: '/relief',
                          params: { practice: trail.id },
                        });
                      }}
                    />
                  ) : (
                    <Button
                      label="See this trail in 3D"
                      kind="secondary"
                      onPress={() => switchView(trail.id)}
                    />
                  )}
                  <Button
                    label="Practice driving this trail"
                    kind="secondary"
                    onPress={() => {
                      router.push({
                        pathname: '/drive',
                        params: { practice: trail.id },
                      });
                    }}
                  />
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
                      label={`${name} · ${formatAge(position.at, now)}`}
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
  status: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  statusButton: { minHeight: 48, borderRadius: 24 },
  statusText: { fontSize: 15, fontWeight: '600', color: colors.text },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
