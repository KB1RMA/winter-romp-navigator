'use dom';

import { type CloseUpPack, PALETTE } from '@romp/shared';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { DOMProps } from 'expo/dom';
import {
  type GeoJSONSource,
  type ImageSource,
  type Map,
  type MapMouseEvent,
  type MapTouchEvent,
  Marker,
} from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import {
  addPicture,
  addShapes,
  allowCloser,
  openShapes,
  type Shapes,
} from '@/components/closeUpEngine';
import { startRelief } from '@/components/reliefEngine';
import { toBytes } from '@/model/base64';
import { glide, type Pose } from '@/model/glide';
import type { MapData } from '@/model/mapData';
import type { MapLayers } from '@/model/mapLayers';
import type { MapMarks } from '@/model/mapStyle';
import type { Pace } from '@/model/pace';
import {
  boundsOf,
  type CloseUpFile,
  type HillScale,
  type ReliefCamera,
  type ReliefFile,
  type ReliefHit,
  type ReliefTruck,
  type ReliefView,
} from '@/model/reliefScene';
import {
  applyTrailStyle,
  groundUrl,
  HAZE,
  LOCAL,
  switchedLayers,
  WIDE_BRIGHTNESS,
} from '@/model/reliefStyle';
import {
  groundBrightness,
  resolveTrailStyle,
  type TrailStyle,
} from '@/model/trailStyle';
import { TRUCK_Y } from '@/model/driveView';

type Props = {
  view: ReliefView;
  marks: MapMarks;
  layers: MapLayers;
  hillScale: HillScale;
  /** The drone close-up to lay over the photo, by id, or null for none. */
  closeUp: (Pick<CloseUpPack, 'corners'> & { id: number }) | null;
  /** Whether its trucks and cabin stand on the land. */
  standing: boolean;
  tablet: boolean;
  /** Pixels covered by buttons and panels. */
  covered: { top: number; right: number; bottom: number; left: number };
  /** Goes up each time the view should start over. */
  restarts: number;
  /** Whether to report speed. */
  measuring: boolean;
  readFile: (file: ReliefFile | CloseUpFile) => Promise<string>;
  onReady: () => void;
  onProblem: (message: string) => void;
  onPace: (pace: Pace) => void;
  /** The chosen trail, outlined. Defaults to the one the view is about. */
  selectedTrailId: string | null;
  /** This truck, drawn while the view is not following it. */
  own: ReliefTruck | null;
  /** Where to start looking, instead of fitting all the trails. */
  start: ReliefCamera | null;
  /** Somewhere to move to. Goes there each time `at` changes. */
  target: { center: [number, number]; at: number } | null;
  /** Given where a drag may stop following. Without it, fingers do nothing while following. */
  onStopFollowing: (() => void) | null;
  onSight: (camera: ReliefCamera) => void;
  onTap: (hit: ReliefHit) => void;
  /** How far the driver has pinched and tilted away from the start, while following. */
  zoomBy: number;
  pitchBy: number;
  onAdjust: (zoomBy: number, pitchBy: number) => void;
  /** The way the camera faces, in degrees from north. */
  onTurn: (bearing: number, pitch: number) => void;
  /** Goes up each time north should be put back at the top. */
  northings: number;
  dom?: DOMProps;
};

/** Positions arrive about once a second, so the view glides from each to the next. */
const GLIDE_MS = 1_000;
/** Trucks crawl, so half of a tablet's 60 frames looks the same and saves heat and battery. */
const GLIDE_FRAME_MS = 1_000 / 30 - 4;
const TILT = { area: 55, trail: 62, follow: 68 };
const FOLLOW_ZOOM = { phone: 18, tablet: 18.4 };
/** How far from a tap a trail or report still counts, in points. */
const TOUCH = 16;

/** A side of the shapes' colors, in dots. All 4096 would take 64 MB, as much as the ground, on a device short of it. */
const COLOR_SIZE = 2048;

const puckShape = ({ course, current }: ReliefTruck) => {
  const color = current ? PALETTE.orange.light : '#868E96';

  return `<svg width="84" height="84" viewBox="0 0 76 76"><circle cx="38" cy="38" r="35" fill="#fff" fill-opacity=".4"/>${
    course === null
      ? `<circle cx="38" cy="38" r="17" fill="${color}" stroke="#fff" stroke-width="5"/>`
      : `<path d="M38 8 L60 62 L38 50 L16 62 Z" fill="${color}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>`
  }</svg>`;
};

const useRelief = (
  { layers, hillScale, tablet, readFile, onReady, onProblem }: Props,
  containerRef: React.RefObject<HTMLDivElement | null>,
) => {
  const [built, setBuilt] = useState<{
    map: Map;
    mapData: MapData;
  } | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const stay = { over: false };
    const starting = startRelief(containerRef.current, readFile, {
      layers,
      hillScale,
      tablet,
    });
    starting
      .then((started) => {
        if (stay.over) return;
        setBuilt(started);
        onReady();
      })
      .catch((error: unknown) => {
        if (stay.over) return;
        onProblem(error instanceof Error ? error.message : String(error));
      });

    return () => {
      stay.over = true;
      // Nothing may touch a map that has been removed.
      setBuilt(null);
      starting.then(
        (started) => {
          started.map.remove();
        },
        () => undefined,
      );
    };
    // Starts once. Changes are applied to the running map below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return built;
};

/** Changes when the screen turns, once the map has its new shape. */
const useSize = (map: Map | null) => {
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

const usePace = (
  map: Map | null,
  measuring: boolean,
  onPace: Props['onPace'],
) => {
  useEffect(() => {
    if (!map || !measuring) return;
    const tally = {
      since: performance.now(),
      last: 0,
      frames: 0,
      drawn: 0,
      slowest: 0,
    };

    const count = () => {
      tally.drawn += 1;
    };

    let frame = 0;

    const tick = (now: number) => {
      tally.frames += 1;
      if (tally.last) tally.slowest = Math.max(tally.slowest, now - tally.last);
      tally.last = now;
      const elapsed = now - tally.since;

      if (elapsed >= 1_000) {
        onPace({
          fps: Math.round((tally.frames * 1_000) / elapsed),
          drawn: Math.round((tally.drawn * 1_000) / elapsed),
          slowestMs: Math.round(tally.slowest),
        });
        Object.assign(tally, { since: now, frames: 0, drawn: 0, slowest: 0 });
      }

      frame = requestAnimationFrame(tick);
    };

    // A pause in the background is not a slow frame.
    const forget = () => {
      Object.assign(tally, {
        since: performance.now(),
        last: 0,
        frames: 0,
        drawn: 0,
        slowest: 0,
      });
    };

    map.on('render', count);
    document.addEventListener('visibilitychange', forget);
    frame = requestAnimationFrame(tick);

    return () => {
      map.off('render', count);
      document.removeEventListener('visibilitychange', forget);
      cancelAnimationFrame(frame);
    };
    // The callback is a new one on every update from the app, and always does the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, measuring]);
};

/** Keeps the camera and the truck's marker on a position that moves. */
const useFollow = (
  map: Map | null,
  view: ReliefView,
  {
    tablet,
    covered,
    zoomBy,
    pitchBy,
    onAdjust,
  }: Pick<Props, 'tablet' | 'covered' | 'zoomBy' | 'pitchBy' | 'onAdjust'>,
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
        pitchBy: map.getPitch() - TILT.follow,
      };
    };

    const settled = (event: { originalEvent?: unknown }) => {
      if (!event.originalEvent) return;
      moved(event);
      onAdjust(movedRef.current.zoomBy, movedRef.current.pitchBy);
    };

    // A pinch must not also turn the view.
    map.touchZoomRotate.disableRotation();
    map.on('zoom', moved);
    map.on('pitch', moved);
    map.on('zoomend', settled);
    map.on('pitchend', settled);
    map.on('touchstart', hold);
    map.on('touchend', release);
    map.on('touchcancel', release);

    return () => {
      map.touchZoomRotate.enableRotation();
      map.off('zoom', moved);
      map.off('pitch', moved);
      map.off('zoomend', settled);
      map.off('pitchend', settled);
      map.off('touchstart', hold);
      map.off('touchend', release);
      map.off('touchcancel', release);
      heldRef.current = false;
    };
    // The callback is a new one on every update from the app, and always does the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, following, touchable, tablet]);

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
        if (!heldRef.current)
          map.jumpTo({
            ...camera,
            zoom: home + movedRef.current.zoomBy,
            pitch: TILT.follow + movedRef.current.pitchBy,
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
    zoomBy,
    pitchBy,
  ]);
};

/** Lays the drone close-up over the photo, and stands its trucks and cabin on the hills. */
const useCloseUp = (
  map: Map | null,
  {
    closeUp,
    standing,
    hillScale,
    layers,
    readFile,
  }: Pick<Props, 'closeUp' | 'standing' | 'hillScale' | 'layers' | 'readFile'>,
) => {
  const bright =
    groundBrightness[resolveTrailStyle(layers.trailStyle).background];
  const id = closeUp?.id ?? null;
  // Every update from the app is a new object, so compare what is in it.
  const corners = JSON.stringify(closeUp?.corners ?? null);
  const [opened, setOpened] = useState<{ id: number; shapes: Shapes } | null>(
    null,
  );
  const wanted = standing ? id : null;
  const shapes =
    wanted !== null && opened?.id === wanted ? opened.shapes : null;

  const shown = id !== null;
  useEffect(() => (map && shown ? allowCloser(map) : undefined), [map, shown]);

  useEffect(() => {
    if (!map || id === null) return;

    return addPicture(
      map,
      {
        corners: JSON.parse(corners) as CloseUpPack['corners'],
        picture: `${LOCAL}://image/close-up-picture`,
      },
      bright,
    );
  }, [map, id, corners, bright]);

  useEffect(() => {
    // Following a truck only puts them away, so they need not be unpacked again.
    if (!map || wanted === null || opened?.id === wanted) return;
    const stay = { over: false };

    readFile('close-up-shapes')
      .then((base64) =>
        openShapes(
          JSON.parse(new TextDecoder().decode(toBytes(base64))) as Omit<
            CloseUpPack,
            'picture'
          >,
          COLOR_SIZE,
        ),
      )
      .then((read) => {
        if (stay.over) read.colors.close();
        else setOpened({ id: wanted, shapes: read });
      })
      .catch((error: unknown) => {
        // The picture still shows them from above.
        console.warn('Could not read the shapes in the close-up', error);
      });

    return () => {
      stay.over = true;
    };
    // The callback is a new one on every update from the app, and always does the same. What is open changes only here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, wanted]);

  // Colors take 16 MB until closed. By now the layer that drew the last ones is gone.
  const lastRef = useRef<Shapes | null>(null);
  useEffect(() => {
    const last = lastRef.current;
    lastRef.current = opened?.shapes ?? null;
    if (last && last !== opened?.shapes) last.colors.close();
  }, [opened]);

  useEffect(
    () =>
      map && shapes ? addShapes(map, shapes, { hillScale, bright }) : undefined,
    [map, shapes, hillScale, bright],
  );
};

/** The land in 3D. Runs in a web view of its own, and only ever shows what the app hands it. */
export default function ReliefScene(props: Props) {
  const { view, layers, hillScale, tablet, covered, restarts } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const built = useRelief(props, containerRef);
  const map = built?.map ?? null;
  const following = view.kind === 'follow';
  const trailId = view.kind === 'area' ? null : view.trailId;
  const { selectedTrailId, own, marks, start, target, onSight } = props;
  const stops = props.onStopFollowing;
  useCloseUp(map, props);
  usePace(map, props.measuring, props.onPace);
  const size = useSize(map);
  useFollow(
    map,
    view,
    {
      tablet,
      covered,
      zoomBy: props.zoomBy,
      pitchBy: props.pitchBy,
      onAdjust: props.onAdjust,
    },
    size,
    Boolean(props.onStopFollowing),
  );
  // Only a chosen trail moves the camera: the one being driven is just outlined.
  const subject = view.kind === 'trail' ? view.trailId : null;

  const { onTap } = props;
  useEffect(() => {
    if (!map) return;

    // Only plain ids are sent: the event holds the map itself, which cannot be.
    const tapped = ({ point }: MapMouseEvent) => {
      // A gloved finger is wider than a line.
      const near: [[number, number], [number, number]] = [
        [point.x - TOUCH, point.y - TOUCH],
        [point.x + TOUCH, point.y + TOUCH],
      ];

      const hit = (layer: string) => {
        const id: unknown = map.queryRenderedFeatures(near, {
          layers: [layer],
        })[0]?.properties.id;

        return typeof id === 'string' ? id : null;
      };

      const obstacleId = hit('obstacle-dots');

      onTap({ obstacleId, trailId: obstacleId ? null : hit('trail-line') });
    };

    map.on('click', tapped);

    return () => {
      map.off('click', tapped);
    };
  }, [map, onTap]);

  const { onTurn, northings } = props;
  useEffect(() => {
    if (!map) return;

    const turned = () => {
      onTurn(Math.round(map.getBearing()), Math.round(map.getPitch()));
    };

    turned();
    map.on('rotate', turned);
    map.on('pitch', turned);

    return () => {
      map.off('rotate', turned);
      map.off('pitch', turned);
    };
  }, [map, onTurn]);

  useEffect(() => {
    if (northings > 0) map?.easeTo({ bearing: 0, duration: 400 });
  }, [map, northings]);

  useEffect(() => {
    Object.entries(marks).forEach(([source, data]) => {
      void map?.getSource<GeoJSONSource>(source)?.setData(data);
    });
  }, [map, marks]);

  const ground = groundUrl(layers);
  useEffect(() => {
    void map?.getSource<ImageSource>('ground')?.updateImage({ url: ground });
  }, [map, ground]);

  useEffect(() => {
    if (!map) return;
    Object.entries(switchedLayers).forEach(([name, ids]) => {
      ids.forEach((id) => {
        map.setLayoutProperty(
          id,
          'visibility',
          layers[name as keyof typeof switchedLayers] ? 'visible' : 'none',
        );
      });
    });
  }, [map, layers]);

  useEffect(() => {
    map?.setTerrain({ source: 'heights', exaggeration: hillScale });
  }, [map, hillScale]);

  const outlined = selectedTrailId ?? trailId;
  // Every update from the app is a new object, so compare what was chosen, not the object.
  const chosen = JSON.stringify(resolveTrailStyle(layers.trailStyle));
  useEffect(() => {
    if (!map) return;
    applyTrailStyle(map, {
      style: JSON.parse(chosen) as TrailStyle,
      tablet,
      selectedTrailId: outlined,
      wideBrightness: WIDE_BRIGHTNESS,
    });
  }, [map, chosen, tablet, outlined]);

  const ownLon = following ? undefined : own?.lon;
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

  useEffect(() => {
    if (target) map?.easeTo({ center: target.center, zoom: 16 });
  }, [map, target]);

  useEffect(() => {
    if (!map || following) return;

    const seen = () => {
      const { lng, lat } = map.getCenter();
      onSight({
        center: [lng, lat],
        zoom: map.getZoom(),
        bearing: map.getBearing(),
      });
    };

    map.on('moveend', seen);

    return () => {
      map.off('moveend', seen);
    };
  }, [map, following, onSight]);

  useEffect(() => {
    if (!map || !following || !stops) return;

    const dragged = ({ originalEvent }: { originalEvent?: unknown }) => {
      // Two fingers are a pinch or a tilt, which keep following.
      const touches =
        originalEvent instanceof TouchEvent ? originalEvent.touches.length : 0;
      if (touches > 1) return;
      stops();
    };

    map.on('dragstart', dragged);

    return () => {
      map.off('dragstart', dragged);
    };
  }, [map, following, stops]);

  useEffect(() => {
    if (!map) return;
    // A stray glove must not turn the view while it follows a truck.
    const gestures = [
      map.dragPan,
      map.touchZoomRotate,
      map.touchPitch,
      map.doubleClickZoom,
    ];
    gestures.forEach((gesture) => {
      if (following && !stops) gesture.disable();
      else gesture.enable();
    });
  }, [map, following, stops]);

  const startedRef = useRef(false);
  useEffect(() => {
    if (!map || following) return;
    const first = !startedRef.current;
    startedRef.current = true;

    // Carry on from where the flat map was looking.
    if (first && start && !subject) {
      map.jumpTo({ ...start, pitch: TILT.area });

      return;
    }

    if (!built) return;
    const line = built.mapData.trails.features.find(
      ({ properties }) => properties.id === subject,
    )?.geometry.coordinates;
    map.setPadding({ top: 0, right: 0, bottom: 0, left: 0 });
    map.fitBounds(line ? boundsOf(line) : built.mapData.trailBounds, {
      padding: {
        top: covered.top + 30,
        right: covered.right + 30,
        bottom: covered.bottom + 30,
        left: covered.left + 30,
      },
      pitch: line ? TILT.trail : TILT.area,
      bearing: 0,
      maxZoom: 17,
      duration: 0,
    });
    // Only for a new subject, a turned screen or when asked, so it never undoes what fingers did.
    // Ending a follow leaves the camera where it was, as on the flat map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, subject, restarts, size]);

  return (
    <div
      ref={containerRef}
      style={{ position: 'fixed', inset: 0, background: HAZE }}
    />
  );
}
