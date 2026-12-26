import {
  type GeoJSONSource,
  type ImageSource,
  type Map,
  Marker,
  NavigationControl,
} from 'maplibre-gl';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { startRelief } from '@/components/reliefEngine';
import type { MapLayers } from '@/model/mapLayers';
import { casingColor, historyLayers } from '@/model/mapStyle';
import {
  groundUrl,
  switchedLayers,
  WIDE_BRIGHTNESS,
} from '@/model/reliefStyle';
import { mapData } from './mapData';
import { groundBrightness, resolveTrailStyle } from '@/model/trailStyle';
import { loadFile } from './mapFiles';
import type { Mark } from './viewState';

/** How far from a tap a trail still counts, in pixels. */
const TOUCH = 16;
const TILT = 55;

export type View = {
  layers: MapLayers;
  threeD: boolean;
  hillScale: number;
  /** An older or current year's map, or null for the live trails. */
  year: number | null;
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
    element.className = 'map';
    containerRef.current.append(element);
    const stay = { over: false };
    const starting = startRelief(element, loadFile, { layers, hillScale });
    starting.then(
      ({ map: started }) => {
        if (stay.over) return;
        started.addControl(
          new NavigationControl({ visualizePitch: true }),
          'top-left',
        );
        started.addSource('year', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });
        historyLayers.forEach((layer) => {
          started.addLayer(layer, 'place-dots');
        });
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
  const map = useStarted(containerRef, view, onProblem);
  const { layers, threeD, hillScale, year, trailId, marks } = view;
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
    show(switchedLayers.trails, layers.trails && year === null);
    show(
      historyLayers.map(({ id }) => id),
      year !== null,
    );
  }, [map, layers, threeD, year]);

  useEffect(() => {
    const chosen = mapData.history.find((candidate) => candidate.year === year);
    if (chosen)
      void map?.getSource<GeoJSONSource>('year')?.setData(chosen.trails);
  }, [map, year]);

  useEffect(() => {
    map?.setPaintProperty('trail-casing', 'line-color', casingColor(trailId));
  }, [map, trailId]);

  useEffect(() => {
    if (!map) return;
    const placed = marks.map(({ lat, lon, label, tone }) => {
      const element = document.createElement('div');
      element.className = `mark-pin ${tone}`;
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
