import { useRef, useState } from 'react';
import type { ViewStateChangeEvent } from '@maplibre/maplibre-react-native';
import {
  Animated,
  type GestureResponderEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useAppState } from '@/hooks/useAppState';
import { useLayout } from '@/hooks/useLayout';
import { useNow } from '@/hooks/useNow';
import {
  angleOnScreen,
  type Gesture,
  releaseView,
  shouldReturn,
  type Sight,
  startView,
  touchView,
} from '@/model/driveView';
import type { Fix } from '@/model/trailMatch';

const ZOOM = { phone: 17, tablet: 17.4 };
const TICK_MS = 1_000;

/** What the driving map shows. Spread `touches` on the view around the map. */
export const useDriveView = (fix: Fix | null, current: boolean) => {
  const { tablet } = useLayout();
  const { mapUp: up } = useAppState();
  const now = useNow(TICK_MS);
  const [view, setView] = useState(() =>
    startView(tablet ? ZOOM.tablet : ZOOM.phone),
  );
  /** Where north is on the screen, in degrees. Outside React, since it changes with every frame. */
  const [north] = useState(() => new Animated.Value(0));
  /** What the camera sees now, and what fingers have done to it since they came down. */
  const sightRef = useRef<{ seen: Sight | null; gesture: Gesture | null }>({
    seen: null,
    gesture: null,
  });

  if (shouldReturn(view, fix, current, now))
    setView({ ...view, mode: 'following', touching: false });

  const touch = () => {
    const at = Date.now();
    setView((before) =>
      // Moves arrive many times a second; one a second is plenty for the timer.
      before.touching && at - before.touched.at < TICK_MS
        ? before
        : touchView(before, at, fix),
    );
  };

  const release = ({ nativeEvent }: GestureResponderEvent) => {
    if (nativeEvent.touches.length > 0) return;
    const { gesture: finished, seen } = sightRef.current;
    sightRef.current = { seen, gesture: null };
    setView((before) => releaseView(before, finished, up, Date.now(), fix));
  };

  return {
    mode: view.mode,
    zoom: view.zoom,
    up,
    pitch: view.pitch[up],
    /** Whether someone moved the whole-area view, so it must stay as it is. */
    adjusted: view.adjusted,
    north,
    /** Whether the camera may move by itself: never under someone's fingers. */
    steering: view.mode === 'following' && !view.touching && fix !== null,
    touches: {
      onTouchStart: () => {
        // The map can coast on after the last touch. That is not part of this one.
        sightRef.current = { ...sightRef.current, gesture: null };
        touch();
      },
      onTouchMove: touch,
      onTouchEnd: release,
      onTouchCancel: release,
    },
    /** Hears about every move of the camera, by fingers or by itself. */
    onSight: ({ nativeEvent }: NativeSyntheticEvent<ViewStateChangeEvent>) => {
      const { userInteraction, center, zoom, bearing, pitch } = nativeEvent;
      const latest = { center, zoom, bearing, pitch };
      const { seen, gesture } = sightRef.current;
      north.setValue(angleOnScreen(0, latest));
      sightRef.current = {
        seen: latest,
        gesture: userInteraction
          ? // From before the first move: on a slow device that is already a big one.
            { start: gesture?.start ?? seen ?? latest, latest }
          : gesture,
      };
    },
    /** A drag on the 3D map, whose touches never reach `touches`. */
    look: () => {
      const at = Date.now();
      setView((before) =>
        before.mode === 'following'
          ? { ...touchView(before, at, fix), mode: 'looking', touching: false }
          : before,
      );
    },
    /** The 3D map came to rest. While looking around, that restarts the wait to go back. */
    looked: () => {
      const at = Date.now();
      setView((before) =>
        before.mode === 'looking'
          ? { ...before, touched: { at, fix } }
          : before,
      );
    },
    /** Puts the compass back to what the flat map shows, after the 3D one turned it. */
    faceFlat: () => {
      const { seen } = sightRef.current;
      north.setValue(seen ? angleOnScreen(0, seen) : 0);
    },
    follow: () => {
      setView((before) => ({ ...before, mode: 'following', touching: false }));
    },
    showArea: () => {
      setView((before) => ({
        ...before,
        mode: 'area',
        adjusted: false,
        touching: false,
      }));
    },
  };
};
