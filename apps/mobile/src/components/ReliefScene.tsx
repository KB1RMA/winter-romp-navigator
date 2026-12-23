'use dom';

import 'maplibre-gl/dist/maplibre-gl.css';
import type { DOMProps } from 'expo/dom';
import {
  type GeoJSONSource,
  type ImageSource,
  type Map,
  Marker,
} from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { type ReadFile, startRelief } from '@/components/reliefEngine';
import { glide, type Pose } from '@/model/glide';
import type { MapLayers } from '@/model/mapLayers';
import type { Pace } from '@/model/pace';
import {
  boundsOf,
  type HillScale,
  type OtherTruck,
  type ReliefTruck,
  type ReliefView,
  truckFeatures,
} from '@/model/reliefScene';
import {
  casingColor,
  groundUrl,
  HAZE,
  switchedLayers,
} from '@/model/reliefStyle';
import { trailBounds, trails } from '@/model/trailMap';

type Props = {
  view: ReliefView;
  others: OtherTruck[];
  layers: MapLayers;
  hillScale: HillScale;
  tablet: boolean;
  /** Pixels covered by buttons and panels. */
  covered: { top: number; right: number; bottom: number; left: number };
  /** Goes up each time the view should start over. */
  restarts: number;
  /** Whether to report speed. */
  measuring: boolean;
  readFile: ReadFile;
  onReady: () => void;
  onProblem: (message: string) => void;
  onPace: (pace: Pace) => void;
  onTap: () => void;
  /** The way the camera faces, in degrees from north. */
  onTurn: (bearing: number) => void;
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
/** Where the truck sits, from the top. Low, to leave room for what is ahead. */
const TRUCK_Y = 0.72;

const puckShape = ({ course, current }: ReliefTruck) => {
  const color = current ? '#D9480F' : '#868E96';

  return `<svg width="84" height="84" viewBox="0 0 76 76"><circle cx="38" cy="38" r="35" fill="#fff" fill-opacity=".4"/>${
    course === null
      ? `<circle cx="38" cy="38" r="17" fill="${color}" stroke="#fff" stroke-width="5"/>`
      : `<path d="M38 8 L60 62 L38 50 L16 62 Z" fill="${color}" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>`
  }</svg>`;
};

const useRelief = (
  { layers, hillScale, readFile, onReady, onProblem }: Props,
  containerRef: React.RefObject<HTMLDivElement | null>,
) => {
  const [map, setMap] = useState<Map | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const stay = { over: false };
    const starting = startRelief(containerRef.current, readFile, {
      layers,
      hillScale,
    });
    starting
      .then((started) => {
        if (stay.over) return;
        setMap(started);
        onReady();
      })
      .catch((error: unknown) => {
        if (stay.over) return;
        onProblem(error instanceof Error ? error.message : String(error));
      });

    return () => {
      stay.over = true;
      // Nothing may touch a map that has been removed.
      setMap(null);
      starting.then(
        (started) => {
          started.remove();
        },
        () => undefined,
      );
    };
    // Starts once. Changes are applied to the running map below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return map;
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
  { tablet, covered }: Pick<Props, 'tablet' | 'covered'>,
  size: string,
) => {
  const following = view.kind === 'follow';
  const truck = following ? view.truck : null;
  const northUp = following && view.northUp;
  const { lon, lat, course = null, current = false } = truck ?? {};
  const shownRef = useRef<Pose | null>(null);
  const markerRef = useRef<Marker | null>(null);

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
    const camera = {
      zoom: tablet ? FOLLOW_ZOOM.tablet : FOLLOW_ZOOM.phone,
      pitch: TILT.follow,
      padding: {
        top: Math.max(height * (2 * TRUCK_Y - 1), covered.top),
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
        map.jumpTo({ ...camera, center, bearing: northUp ? 0 : pose.bearing });
      }

      if (share < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
    };
  }, [map, following, lon, lat, course, northUp, tablet, covered.top, size]);
};

/** The land in 3D. Runs in a web view of its own, and only ever shows what the app hands it. */
export default function ReliefScene(props: Props) {
  const { view, others, layers, hillScale, tablet, covered, restarts } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const map = useRelief(props, containerRef);
  const following = view.kind === 'follow';
  const trailId = view.kind === 'area' ? null : view.trailId;
  usePace(map, props.measuring, props.onPace);
  const size = useSize(map);
  useFollow(map, view, { tablet, covered }, size);

  const { onTap } = props;
  useEffect(() => {
    if (!map) return;

    // The event holds the map itself, which cannot be sent to the app.
    const tapped = () => {
      onTap();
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
      onTurn(Math.round(map.getBearing()));
    };

    turned();
    map.on('rotate', turned);

    return () => {
      map.off('rotate', turned);
    };
  }, [map, onTurn]);

  useEffect(() => {
    if (northings > 0) map?.easeTo({ bearing: 0, duration: 400 });
  }, [map, northings]);

  useEffect(() => {
    void map
      ?.getSource<GeoJSONSource>('trucks')
      ?.setData(truckFeatures(others));
  }, [map, others]);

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

  useEffect(() => {
    map?.setPaintProperty('trail-casing', 'line-color', casingColor(trailId));
  }, [map, trailId]);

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
      if (following) gesture.disable();
      else gesture.enable();
    });
  }, [map, following]);

  useEffect(() => {
    if (!map || following) return;
    const line = trails.features.find(
      ({ properties }) => properties.id === trailId,
    )?.geometry.coordinates;
    map.setPadding({ top: 0, right: 0, bottom: 0, left: 0 });
    map.fitBounds(line ? boundsOf(line) : trailBounds, {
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, following, trailId, restarts, size]);

  return (
    <div
      ref={containerRef}
      style={{ position: 'fixed', inset: 0, background: HAZE }}
    />
  );
}
