import type { CameraRef } from '@maplibre/maplibre-react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  findMe,
  startSharing,
  stopRecording,
  stopSharing,
} from '@/actions/locationActions';
import { showAllTrails, useMapPadding } from '@/components/BaseMap';
import { KeepScreenOn } from '@/components/KeepScreenOn';
import { LayerPicker } from '@/components/LayerPicker';
import { MapFrame } from '@/components/MapFrame';
import { ObstacleLayer } from '@/components/ObstacleLayer';
import { ObstacleSheet } from '@/components/ObstacleSheet';
import { RoundButton } from '@/components/RoundButton';
import { SimulationBanner } from '@/components/SimulationBanner';
import { TrailMap } from '@/components/TrailMap';
import { TrailSheet } from '@/components/TrailSheet';
import { UnfinishedReport } from '@/components/UnfinishedReport';
import { Body, Button, Card, colors } from '@/components/ui';
import { useLive } from '@/hooks/liveContext';
import { useAppState } from '@/hooks/useAppState';
import { useLayout } from '@/hooks/useLayout';
import { useNow } from '@/hooks/useNow';
import { useReports } from '@/hooks/useReports';
import { useTracks } from '@/hooks/useTracks';
import { formatAge } from '@/model/geo';
import type { TrailProperties } from '@/model/trailMap';

const ZOOM_MS = 500;

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const { tablet, controls } = useLayout();
  const mapPadding = useMapPadding();
  const cameraRef = useRef<CameraRef>(null);
  const { session, sharingUntil, recordingId } = useAppState();
  const { group, connected, publishedGroups } = useLive();
  const tracks = useTracks();
  const now = useNow();
  const [permission] = Location.useForegroundPermissions();
  const [located, setLocated] = useState(false);
  const [showLayers, setShowLayers] = useState(false);
  const [showGroup, setShowGroup] = useState(false);
  const [following, setFollowing] = useState(false);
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

  const follow = async () => {
    if (following) {
      setFollowing(false);

      return;
    }

    const center = await findMe();
    setLocated(true);
    cameraRef.current?.easeTo({ center, zoom: 16.5, duration: ZOOM_MS });
    // Following takes over the camera, so it would cut the zoom short.
    await new Promise((resolve) => {
      setTimeout(resolve, ZOOM_MS + 100);
    });
    setFollowing(true);
  };

  const flyTo = (center: [number, number]) => {
    setFollowing(false);
    cameraRef.current?.easeTo({ center, zoom: 16 });
  };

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
              publishedGroups={publishedGroups.filter(
                ({ id }) => id !== group?.id,
              )}
              tracks={tracks}
              selectedTrailId={trail?.id ?? null}
              onSelectTrail={(selected) => {
                setTrail(selected);
                setObstacleId(null);
                setShowLayers(false);
                setShowGroup(false);
              }}
              showUser={located || Boolean(permission?.granted)}
              following={following}
              onStopFollowing={() => {
                setFollowing(false);
              }}
              now={now}
            >
              <ObstacleLayer
                obstacles={obstacles}
                now={now}
                onSelect={(id) => {
                  setObstacleId(id);
                  setTrail(null);
                  setShowLayers(false);
                  setShowGroup(false);
                }}
              />
            </TrailMap>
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
                setFollowing(false);
                showAllTrails(cameraRef.current, mapPadding);
              }}
            />
            <RoundButton
              icon="navigate"
              label="Follow my location"
              selected={following}
              onPress={follow}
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
                    threeD: false,
                    onSwitch: () => {
                      setShowLayers(false);
                      router.push('/relief');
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
                  <Button
                    label="See this trail in 3D"
                    kind="secondary"
                    onPress={() => {
                      router.push({
                        pathname: '/relief',
                        params: { trail: trail.id },
                      });
                    }}
                  />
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
