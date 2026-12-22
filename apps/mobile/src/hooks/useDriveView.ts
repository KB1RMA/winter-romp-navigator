import { useRef, useState } from 'react';
import type { ViewStateChangeEvent } from '@maplibre/maplibre-react-native';
import type { GestureResponderEvent, NativeSyntheticEvent } from 'react-native';
import { useLayout } from '@/hooks/useLayout';
import { useNow } from '@/hooks/useNow';
import {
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
  const now = useNow(TICK_MS);
  const [view, setView] = useState(() =>
    startView(tablet ? ZOOM.tablet : ZOOM.phone),
  );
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
    setView((before) => releaseView(before, finished, Date.now(), fix));
  };

  return {
    mode: view.mode,
    zoom: view.zoom,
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
      sightRef.current = {
        seen: latest,
        gesture: userInteraction
          ? // From before the first move: on a slow device that is already a big one.
            { start: gesture?.start ?? seen ?? latest, latest }
          : gesture,
      };
    },
    follow: () => {
      setView((before) => ({ ...before, mode: 'following', touching: false }));
    },
    showArea: () => {
      setView((before) => ({ ...before, mode: 'area', touching: false }));
    },
  };
};
