import {
  type ImageSource,
  type Map,
  Marker,
  NavigationControl,
  type PaddingOptions,
} from 'maplibre-gl';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { addPicture, addShapes, allowCloser } from '@/components/closeUpEngine';
import { startRelief } from '@/components/reliefEngine';
import {
  FOLLOW_TILT,
  useDragToLook,
  useFollow,
  useOwnPuck,
  useSize,
} from '@/components/reliefFollow';
import { startView } from '@/model/driveView';
import type { LngLat } from '@/model/geo';
import { type MapLayers, showsCloseUp } from '@/model/mapLayers';
import { casingColor } from '@/model/mapStyle';
import type { ReliefTruck } from '@/model/reliefScene';
import {
  groundUrl,
  switchedLayers,
  WIDE_BRIGHTNESS,
} from '@/model/reliefStyle';
import { useCloseUp } from './closeUp';
import { useMapData } from './mapData';
import { groundBrightness, resolveTrailStyle } from '@/model/trailStyle';
import { loadFile } from './mapFiles';
import type { DriveOnMap, Mark } from './viewState';
import styles from './useMap.module.css';

/** How far from a tap a trail still counts, in pixels. */
const TOUCH = 16;
const TILT = 55;
/** Room around the trails when all of them are shown, in pixels. */
const FIT_PADDING = 40;

/** Close enough to tell one trail from the next. */
const FOUND_ZOOM = 16;

/** Room the trails keep even when a panel takes most of the map. */
const LEAST_SHOWN = 120;

/** Padding that keeps the trails clear of an open panel, beside them or below. */
const paddingAround = (map: Map) => {
  const frame = map.getContainer().getBoundingClientRect();
  const stage = map.getContainer().closest('[data-stage]');
  const panel = stage?.querySelector('[data-panel]')?.getBoundingClientRect();
  const even = {
    top: FIT_PADDING,
    right: FIT_PADDING,
    bottom: FIT_PADDING,
    left: FIT_PADDING,
  };
  const room = (size: number) => size - FIT_PADDING - LEAST_SHOWN;
  // Upright, the driving view's cards lie over the top and bottom of the map.
  const cards = [...(stage?.querySelectorAll('[data-card]') ?? [])]
    .map((card) => card.getBoundingClientRect())
    .filter(({ right }) => right > frame.left);

  if (cards.length > 0) {
    const middle = frame.top + frame.height / 2;
    const above = cards.filter(({ top }) => top < middle);
    const below = cards.filter(({ top }) => top >= middle);

    const top = Math.max(0, ...above.map(({ bottom }) => bottom - frame.top));
    const bottom = Math.max(0, ...below.map(({ top }) => frame.bottom - top));
    // On a small phone they can take most of it, so each gives up its share.
    const most = Math.max(0, frame.height - LEAST_SHOWN - 2 * FIT_PADDING);
    const share = Math.min(1, most / Math.max(1, top + bottom));

    return {
      ...even,
      top: top * share + FIT_PADDING,
      bottom: bottom * share + FIT_PADDING,
    };
  }

  if (!panel) return even;
  if (panel.width < frame.width * 0.8)
    return {
      ...even,
      left: Math.min(panel.right - frame.left + FIT_PADDING, room(frame.width)),
    };
  // On an upright phone the buttons sit in a row above the panel.
  const tools = stage?.querySelector('[data-tools]')?.getBoundingClientRect();

  return {
    ...even,
    bottom: Math.min(
      frame.bottom - (tools?.top ?? panel.top) + FIT_PADDING,
      room(frame.height),
    ),
  };
};

/** What a panel or cards cover, without the room around the trails. */
const coveredOf = ({ top, right, bottom, left }: Required<PaddingOptions>) => ({
  top: top - FIT_PADDING,
  right: right - FIT_PADDING,
  bottom: bottom - FIT_PADDING,
  left: left - FIT_PADDING,
});

export type View = {
  layers: MapLayers;
  threeD: boolean;
  hillScale: number;
  /** Goes up each time someone asks to see all the trails. */
  fits: number;
  trailId: string | null;
  marks: Mark[];
  /** What the driving view shows, or null while it is closed. */
  drive: DriveOnMap | null;
  /** This device outside the driving view, or null while it is not shown. */
  me: ReliefTruck | null;
  /** Where to go when it is found. */
  foundAt: LngLat | null;
};

const NOTHING_COVERED = { top: 0, right: 0, bottom: 0, left: 0 };
/** How the flat map leans while it follows, as in the app. */
const FLAT_TILT = startView(0).pitch;
const ignore = () => undefined;

/** Large enough to be a tablet on a windshield rather than a phone. */
const isTablet = () =>
  matchMedia('(min-width: 600px) and (min-height: 600px)').matches;

/** Keeps the map on this device's truck while the driving view is open. */
const useDriveOnMap = (
  map: Map | null,
  drive: DriveOnMap | null,
  threeD: boolean,
  me: ReliefTruck | null,
) => {
  const truck = drive?.truck ?? null;
  const camera = drive?.camera;
  const following = camera?.mode === 'following' && truck !== null;
  const northUp = camera?.northUp ?? false;
  const size = useSize(map);

  useFollow(
    map,
    following
      ? { kind: 'follow', truck, northUp, trailId: null }
      : { kind: 'area' },
    {
      tablet: isTablet(),
      covered: NOTHING_COVERED,
      pitch: threeD ? FOLLOW_TILT : FLAT_TILT[northUp ? 'north' : 'heading'],
      zoomBy: camera?.zoomBy ?? 0,
      pitchBy: camera?.pitchBy ?? 0,
      onAdjust: drive?.onAdjust ?? ignore,
    },
    size,
    true,
  );
  useOwnPuck(map, following ? null : drive ? truck : me);
  useDragToLook(map, following ? (drive?.onLook ?? null) : null);

  const driving = drive !== null;
  // The truck sits low on the screen. Everything else is centered.
  useEffect(() => {
    if (!map || !driving) return;

    return () => {
      map.setPadding(NOTHING_COVERED);
    };
  }, [map, driving]);

  return { driving, following };
};

const useStarted = (
  containerRef: RefObject<HTMLDivElement | null>,
  { layers, hillScale }: View,
  onProblem: (message: string) => void,
) => {
  const [map, setMap] = useState<Map | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    // Its own element, so a map still starting for an earlier mount cannot draw into this one.
    const element = document.createElement('div');
    element.className = styles.map ?? '';
    containerRef.current.append(element);
    const stay = { over: false };
    const starting = startRelief(element, loadFile, { layers, hillScale });
    starting.then(
      ({ map: started }) => {
        if (stay.over) return;
        setMap(started);
      },
      (error: unknown) => {
        if (!stay.over)
          onProblem(error instanceof Error ? error.message : String(error));
      },
    );

    return () => {
      stay.over = true;
      setMap(null);
      starting.then(
        ({ map: started }) => {
          started.remove();
          element.remove();
        },
        () => {
          element.remove();
        },
      );
    };
    // Starts once. Changes are applied to the running map below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return map;
};

/** The phone app's map, kept matching what the controls say. */
export const useMap = (
  containerRef: RefObject<HTMLDivElement | null>,
  view: View,
  {
    onTrail,
    onProblem,
  }: {
    onTrail: (id: string | null) => void;
    onProblem: (message: string) => void;
  },
) => {
  const { trailBounds } = useMapData();
  const map = useStarted(containerRef, view, onProblem);
  const { layers, threeD, hillScale, fits, marks, drive, me, foundAt } = view;
  const trailId = drive ? drive.trailId : view.trailId;
  const { driving, following } = useDriveOnMap(map, drive, threeD, me);
  const tappedRef = useRef(onTrail);

  useEffect(() => {
    tappedRef.current = onTrail;
  });

  useEffect(() => {
    if (!map) return;
    const tap = map.on('click', ({ point }) => {
      const [first] = map.queryRenderedFeatures(
        [
          [point.x - TOUCH, point.y - TOUCH],
          [point.x + TOUCH, point.y + TOUCH],
        ],
        { layers: ['trail-casing', 'trail-line'] },
      );
      const id: unknown = first?.properties['id'];
      tappedRef.current(typeof id === 'string' ? id : null);
    });

    return () => {
      tap.unsubscribe();
    };
  }, [map]);

  // In 3D the sphere in MapView takes the place of the compass.
  useEffect(() => {
    if (!map) return;
    const control = new NavigationControl({ showCompass: !threeD });
    map.addControl(control, 'top-right');

    return () => {
      map.removeControl(control);
    };
  }, [map, threeD]);

  useEffect(() => {
    if (!map) return;
    map.setTerrain(
      threeD ? { source: 'heights', exaggeration: hillScale } : null,
    );
  }, [map, threeD, hillScale]);

  useEffect(() => {
    if (!map) return;

    if (threeD) {
      map.dragRotate.enable();
      map.touchPitch.enable();
    } else {
      map.dragRotate.disable();
      map.touchPitch.disable();
    }

    // The driving view tilts and turns the map itself.
    if (driving) return;

    if (threeD) {
      map.easeTo({ pitch: TILT, duration: 600 });
    } else {
      map.easeTo({ pitch: 0, bearing: 0, duration: 600 });
    }
  }, [map, threeD, driving]);

  useEffect(() => {
    if (!map) return;
    void map
      .getSource<ImageSource>('ground')
      ?.updateImage({ url: groundUrl(layers) });
    // Past the survey the flat photo keeps its color; in 3D that ground is level, so it stays faded.
    const faded = threeD || layers.ground === 'terrain';
    map.setPaintProperty('photo-wide', 'raster-saturation', faded ? -0.85 : 0);
    const style = resolveTrailStyle(layers.trailStyle);
    map.setPaintProperty(
      'photo-wide',
      'raster-brightness-max',
      (faded ? WIDE_BRIGHTNESS : 1) * groundBrightness[style.background],
    );

    const show = (ids: string[], shown: boolean) => {
      ids.forEach((id) => {
        map.setLayoutProperty(id, 'visibility', shown ? 'visible' : 'none');
      });
    };

    show(switchedLayers.contours, layers.contours);
    show(switchedLayers.water, layers.water);
    show(switchedLayers.trails, layers.trails);
  }, [map, layers, threeD]);

  const { background } = resolveTrailStyle(layers.trailStyle);
  const bright = groundBrightness[background];
  const closeUpWanted = showsCloseUp(layers);
  const answer = useCloseUp(closeUpWanted);
  const closeUp = closeUpWanted && typeof answer === 'object' ? answer : null;

  const closeUpShown = closeUp !== null;

  useEffect(
    () => (map && closeUpShown ? allowCloser(map) : undefined),
    [map, closeUpShown],
  );

  useEffect(
    () => (map && closeUp ? addPicture(map, closeUp, bright) : undefined),
    [map, closeUp, bright],
  );

  // Only in 3D: seen from straight above, the picture already shows them.
  useEffect(
    () =>
      map && closeUp && threeD
        ? addShapes(map, closeUp, { hillScale, bright })
        : undefined,
    [map, closeUp, threeD, hillScale, bright],
  );

  // Fitted once on arrival too: the engine's own first fit leaves the ends of the trails off screen.
  const fittedRef = useRef<number | null>(null);

  useEffect(() => {
    // Following moves the camera too, and would stop this on its way.
    if (!map || following || fits === fittedRef.current) return;
    fittedRef.current = fits;
    const padding = paddingAround(map);
    const [west, south, east, north] = trailBounds;
    // In place of the padding it has from following a truck or an earlier fit, not added to it.
    const fitted = map.cameraForBounds(trailBounds, {
      padding,
      absolutePadding: true,
    });
    // The padding stays on the camera, so that hills too are centered in what the panel leaves open.
    map.easeTo({
      center: [(west + east) / 2, (south + north) / 2],
      zoom: fitted?.zoom ?? map.getMinZoom(),
      pitch: threeD ? TILT : 0,
      bearing: 0,
      padding: coveredOf(padding),
      duration: 600,
    });
  }, [map, following, fits, threeD, trailBounds]);

  useEffect(() => {
    if (!map || !foundAt) return;
    map.easeTo({
      center: foundAt,
      // Never farther out than someone already is.
      zoom: Math.max(map.getZoom(), FOUND_ZOOM),
      padding: coveredOf(paddingAround(map)),
      duration: 600,
    });
  }, [map, foundAt]);

  useEffect(() => {
    map?.setPaintProperty('trail-casing', 'line-color', casingColor(trailId));
  }, [map, trailId]);

  useEffect(() => {
    if (!map) return;
    const placed = marks.map(({ lat, lon, label, tone, rough }) => {
      const element = document.createElement('div');
      element.className = [styles.mark, styles[tone], rough && styles.rough]
        .filter(Boolean)
        .join(' ');
      element.textContent = label;

      return new Marker({ element, anchor: 'bottom' })
        .setLngLat([lon, lat])
        .addTo(map);
    });

    return () => {
      placed.forEach((marker) => marker.remove());
    };
  }, [map, marks]);

  return map;
};
