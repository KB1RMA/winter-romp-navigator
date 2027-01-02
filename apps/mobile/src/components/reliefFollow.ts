/** Follows a truck on the 3D map. Shared by the app's 3D view and the web map. */
import { PALETTE } from '@romp/shared';
import {
  type Map,
  type MapTouchEvent,
  type MapWheelEvent,
  Marker,
} from 'maplibre-gl';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { TRUCK_Y } from '@/model/driveView';
import { glide, type Pose } from '@/model/glide';
import type { ReliefTruck, ReliefView } from '@/model/reliefScene';

/** Positions arrive about once a second, so the view glides from each to the next. */
const GLIDE_MS = 1_000;
/** Trucks crawl, so half of a tablet's 60 frames looks the same and saves heat and battery. */
const GLIDE_FRAME_MS = 1_000 / 30 - 4;
/** How far the camera leans over the land while it follows. */
export const FOLLOW_TILT = 68;
/** A mouse wheel has no end of its own. This long without a turn counts as one. */
const WHEEL_MS = 300;
const FOLLOW_ZOOM = { phone: 18, tablet: 18.4 };

type FollowOptions = {
  tablet: boolean;
  /** Pixels covered by buttons and panels. */
  covered: { top: number; right: number; bottom: number; left: number };
  /** How far the camera leans before anyone tilts it. */
  pitch?: number;
  /** How far the driver has pinched and tilted away from the start. */
  zoomBy: number;
  pitchBy: number;
  onAdjust: (zoomBy: number, pitchBy: number) => void;
  /** Whether something else has the camera, from `useSteering`. */
  steeredRef?: RefObject<boolean>;
};

const puckShape = ({ course, current }: ReliefTruck) => {
  const color = current ? PALETTE.orange.light : '#868E96';

  return `<svg width="84" height="84" viewBox="0 0 76 76"><circle cx="38" cy="38" r="35" fill="#fff" fill-opacity=".4"/>${
    course === null
      ? `<circle cx="38" cy="38" r="17" fill="${color}" stroke="#fff" stroke-width="5"/>`
      : `<path d="M38 8 L60 62 L38 50 L16 62 Z" fill="${color}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>`
  }</svg>`;
};

/** Changes when the screen turns, once the map has its new shape. */
export const useSize = (map: Map | null) => {
  const [size, setSize] = useState('');

  useEffect(() => {
    if (!map) return;

    const measure = () => {
      const { clientWidth, clientHeight } = map.getContainer();
      setSize(`${String(clientWidth)}x${String(clientHeight)}`);
    };

    map.on('resize', measure);

    return () => {
      map.off('resize', measure);
    };
  }, [map]);

  return size;
};

/** Keeps the camera and the truck's marker on a position that moves. */
export const useFollow = (
  map: Map | null,
  view: ReliefView,
  {
    tablet,
    covered,
    pitch = FOLLOW_TILT,
    zoomBy,
    pitchBy,
    onAdjust,
    steeredRef,
  }: FollowOptions,
  size: string,
  /** Whether fingers may move the map while it follows. */
  touchable: boolean,
) => {
  const following = view.kind === 'follow';
  const truck = following ? view.truck : null;
  const northUp = following && view.northUp;
  const { lon, lat, course = null, current = false } = truck ?? {};
  const shownRef = useRef<Pose | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const heldRef = useRef(false);
  /** Kept here as well as in the app, so the next frame after a pinch does not undo it. */
  const movedRef = useRef({ zoomBy, pitchBy });

  useEffect(() => {
    movedRef.current = { zoomBy, pitchBy };
  }, [zoomBy, pitchBy]);

  // Moving the camera cancels a drag that is just starting, so it waits while fingers are down.
  useEffect(() => {
    if (!map || !following || !touchable) return;

    const hold = () => {
      heldRef.current = true;
    };

    const release = ({ originalEvent }: MapTouchEvent) => {
      heldRef.current = originalEvent.touches.length > 0;
    };

    const home = tablet ? FOLLOW_ZOOM.tablet : FOLLOW_ZOOM.phone;

    // Only fingers count: the camera also moves itself.
    const moved = ({ originalEvent }: { originalEvent?: unknown }) => {
      if (!originalEvent) return;
      movedRef.current = {
        zoomBy: map.getZoom() - home,
        pitchBy: map.getPitch() - pitch,
      };
    };

    const settled = (event: { originalEvent?: unknown }) => {
      if (!event.originalEvent) return;
      moved(event);
      onAdjust(movedRef.current.zoomBy, movedRef.current.pitchBy);
    };

    // Zooming with a wheel does not say who did it, so the camera waits for it as for fingers.
    let wheeling: ReturnType<typeof setTimeout> | undefined;

    const wheel = (event: MapWheelEvent) => {
      const finish = () => {
        // A slow device may not have drawn any of it yet.
        if (map.isZooming()) {
          wheeling = setTimeout(finish, WHEEL_MS);

          return;
        }

        heldRef.current = false;
        settled(event);
      };

      hold();
      clearTimeout(wheeling);
      wheeling = setTimeout(finish, WHEEL_MS);
    };

    // A pinch must not also turn the view.
    map.touchZoomRotate.disableRotation();
    map.on('zoom', moved);
    map.on('pitch', moved);
    map.on('zoomend', settled);
    map.on('pitchend', settled);
    map.on('wheel', wheel);
    map.on('touchstart', hold);
    map.on('touchend', release);
    map.on('touchcancel', release);

    return () => {
      map.touchZoomRotate.enableRotation();
      map.off('zoom', moved);
      map.off('pitch', moved);
      map.off('zoomend', settled);
      map.off('pitchend', settled);
      clearTimeout(wheeling);
      map.off('wheel', wheel);
      map.off('touchstart', hold);
      map.off('touchend', release);
      map.off('touchcancel', release);
      heldRef.current = false;
    };
    // The callback is a new one on every update from the app, and always does the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, following, touchable, tablet, pitch]);

  useEffect(() => {
    if (!map || !following) return;
    const element = document.createElement('div');
    const puck = new Marker({
      element,
      rotationAlignment: 'map',
      pitchAlignment: 'map',
      // A hill in front never hides the truck.
      opacityWhenCovered: '0.75',
    });
    markerRef.current = puck;

    return () => {
      puck.remove();
      markerRef.current = null;
      shownRef.current = null;
    };
  }, [map, following]);

  useEffect(() => {
    if (!markerRef.current) return;
    markerRef.current.getElement().innerHTML = puckShape({
      lon: 0,
      lat: 0,
      course,
      current,
    });
  }, [map, following, course, current]);

  useEffect(() => {
    const puck = markerRef.current;
    if (!map || !puck || lon === undefined || lat === undefined) return;
    const to = { lon, lat, bearing: course ?? shownRef.current?.bearing ?? 0 };
    const from = shownRef.current ?? to;
    const height = map.getContainer().clientHeight;
    const truckY = northUp ? TRUCK_Y.north : TRUCK_Y.heading;
    const home = tablet ? FOLLOW_ZOOM.tablet : FOLLOW_ZOOM.phone;
    const camera = {
      padding: {
        top: Math.max(height * (2 * truckY - 1), covered.top),
        right: 0,
        bottom: 0,
        left: 0,
      },
    };
    let frame = 0;
    let start = 0;
    let drawnAt = 0;

    const tick = (now: number) => {
      start ||= now;
      const share = Math.min((now - start) / GLIDE_MS, 1);

      if (share === 1 || now - drawnAt >= GLIDE_FRAME_MS) {
        const pose = glide(from, to, share);
        const center: [number, number] = [pose.lon, pose.lat];
        shownRef.current = pose;
        drawnAt = now;
        puck.setLngLat(center).setRotation(pose.bearing).addTo(map);
        if (!heldRef.current && !steeredRef?.current)
          map.jumpTo({
            ...camera,
            zoom: home + movedRef.current.zoomBy,
            pitch: pitch + movedRef.current.pitchBy,
            center,
            bearing: northUp ? 0 : pose.bearing,
          });
      }

      if (share < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
    };
  }, [
    map,
    following,
    lon,
    lat,
    course,
    northUp,
    tablet,
    covered.top,
    size,
    pitch,
    zoomBy,
    pitchBy,
    steeredRef,
  ]);
};

/**
 * Lets something outside the map, which hears no touches there, take the camera from `useFollow`. Following stops only
 * once the app says so, a moment later, so the camera stays taken until then even if the drag is already over.
 */
export const useSteering = (following: boolean, stops: (() => void) | null) => {
  const steeredRef = useRef(false);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (!following && !draggingRef.current) steeredRef.current = false;
  }, [following]);

  return {
    steeredRef,
    /** Call for every move, since following can also start in the middle of a drag. */
    take: () => {
      draggingRef.current = true;
      steeredRef.current = true;
      if (following) stops?.();
    },
    release: () => {
      draggingRef.current = false;
      if (following) stops?.();
      else steeredRef.current = false;
    },
  };
};

/** Draws this truck while the view is not following it. */
export const useOwnPuck = (map: Map | null, own: ReliefTruck | null) => {
  const ownLon = own?.lon;
  const ownLat = own?.lat;
  const ownCourse = own?.course ?? null;
  const ownCurrent = own?.current ?? false;
  useEffect(() => {
    if (!map || ownLon === undefined || ownLat === undefined) return;
    const element = document.createElement('div');
    element.innerHTML = puckShape({
      lon: ownLon,
      lat: ownLat,
      course: ownCourse,
      current: ownCurrent,
    });
    const puck = new Marker({
      element,
      rotationAlignment: 'map',
      pitchAlignment: 'map',
      opacityWhenCovered: '0.75',
    })
      .setLngLat([ownLon, ownLat])
      .setRotation(ownCourse ?? 0)
      .addTo(map);

    return () => {
      puck.remove();
    };
  }, [map, ownLon, ownLat, ownCourse, ownCurrent]);
};

/** Calls `stops` when one finger, or a mouse, drags the map. Null while there is nothing to stop. */
export const useDragToLook = (map: Map | null, stops: (() => void) | null) => {
  useEffect(() => {
    if (!map || !stops) return;

    const dragged = ({ originalEvent }: { originalEvent?: unknown }) => {
      // Two fingers are a pinch or a tilt, which keep following.
      // Some desktop browsers have no TouchEvent to compare with.
      const touches =
        originalEvent instanceof UIEvent && 'touches' in originalEvent
          ? (originalEvent as TouchEvent).touches.length
          : 0;
      if (touches > 1) return;
      stops();
    };

    map.on('dragstart', dragged);

    return () => {
      map.off('dragstart', dragged);
    };
  }, [map, stops]);
};
