import {
  type ImageSource,
  type Map,
  Marker,
  NavigationControl,
} from 'maplibre-gl';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { addPicture, addShapes, allowCloser } from '@/components/closeUpEngine';
import { startRelief } from '@/components/reliefEngine';
import { type MapLayers, showsCloseUp } from '@/model/mapLayers';
import { casingColor } from '@/model/mapStyle';
import {
  groundUrl,
  switchedLayers,
  WIDE_BRIGHTNESS,
} from '@/model/reliefStyle';
import { useCloseUp } from './closeUp';
import { useMapData } from './mapData';
import { groundBrightness, resolveTrailStyle } from '@/model/trailStyle';
import { loadFile } from './mapFiles';
import type { Mark } from './viewState';
import styles from './useMap.module.css';

/** How far from a tap a trail still counts, in pixels. */
const TOUCH = 16;
const TILT = 55;
/** Room around the trails when all of them are shown, in pixels. */
const FIT_PADDING = 40;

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
  if (!panel) return even;
  const room = (size: number) => size - FIT_PADDING - LEAST_SHOWN;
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

export type View = {
  layers: MapLayers;
  threeD: boolean;
  hillScale: number;
  /** Goes up each time someone asks to see all the trails. */
  fits: number;
  trailId: string | null;
  marks: Mark[];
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
        started.addControl(
          new NavigationControl({ visualizePitch: true }),
          'top-right',
        );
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
  const { layers, threeD, hillScale, fits, trailId, marks } = view;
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
      map.easeTo({ pitch: TILT, duration: 600 });
    } else {
      map.dragRotate.disable();
      map.touchPitch.disable();
      map.easeTo({ pitch: 0, bearing: 0, duration: 600 });
    }
  }, [map, threeD]);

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
    if (!map || fits === fittedRef.current) return;
    fittedRef.current = fits;
    const padding = paddingAround(map);
    const [west, south, east, north] = trailBounds;
    const fitted = map.cameraForBounds(trailBounds, { padding });
    // The padding stays on the camera, so that hills too are centered in what the panel leaves open.
    map.easeTo({
      center: [(west + east) / 2, (south + north) / 2],
      ...(fitted?.zoom === undefined ? {} : { zoom: fitted.zoom }),
      pitch: threeD ? TILT : 0,
      bearing: 0,
      padding: {
        top: padding.top - FIT_PADDING,
        right: padding.right - FIT_PADDING,
        bottom: padding.bottom - FIT_PADDING,
        left: padding.left - FIT_PADDING,
      },
      duration: 600,
    });
  }, [map, fits, threeD, trailBounds]);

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

  return map !== null;
};
