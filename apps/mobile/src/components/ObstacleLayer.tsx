import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';
import type { ExpressionSpecification } from '@maplibre/maplibre-gl-style-spec';
import { useMemo } from 'react';
import { conditionStyles, OLD_COLOR } from '@/components/conditionStyles';
import { useGlyphs } from '@/hooks/useGlyphs';
import { useLayout } from '@/hooks/useLayout';
import { type Obstacle, obstacleName } from '@/model/obstacles';
import { describeReport, freshness, minutesOld } from '@/model/reports';
import { trailNetwork } from '@/model/trailNetwork';

/** Matches the font bundled in assets/glyphs. */
const FONT = ['Noto Sans Medium'];
const FADED: ExpressionSpecification = [
  'match',
  ['get', 'freshness'],
  'fresh',
  1,
  'aging',
  0.75,
  0.6,
];

type Props = {
  obstacles: Obstacle[];
  now: number;
  onSelect: (id: string) => void;
};

/** What people last said about each obstacle. Give it to a `TrailMap` as a child. */
export const ObstacleLayer = ({ obstacles, now, onSelect }: Props) => {
  const labels = Boolean(useGlyphs());
  const { tablet } = useLayout();
  const features = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: obstacles.map((obstacle) => {
        const { id, point, onMap, reports } = obstacle;
        const [latest] = reports;
        const age = latest ? freshness(latest, now) : null;

        return {
          type: 'Feature' as const,
          id,
          properties: {
            id,
            reported: latest !== undefined,
            minutes: latest ? minutesOld(latest, now) : 0,
            freshness: age,
            color:
              latest && age !== 'old'
                ? conditionStyles[latest.condition].color
                : OLD_COLOR,
            label: latest
              ? [
                  // The map already names its own places.
                  ...(onMap ? [] : [obstacleName(trailNetwork, obstacle)]),
                  describeReport(latest, now),
                ].join('\n')
              : '',
          },
          geometry: { type: 'Point' as const, coordinates: point },
        };
      }),
    }),
    [obstacles, now],
  );

  return (
    <GeoJSONSource
      id="obstacles"
      data={features}
      onPress={(event) => {
        event.stopPropagation();
        const id: unknown = event.nativeEvent.features[0]?.properties?.id;
        if (typeof id === 'string') onSelect(id);
      }}
    >
      <Layer
        id="obstacle-targets"
        type="circle"
        paint={{ 'circle-radius': 24, 'circle-opacity': 0 }}
      />
      <Layer
        id="obstacle-dots"
        type="circle"
        filter={['get', 'reported']}
        paint={{
          'circle-radius': tablet ? 13 : 11,
          'circle-color': ['get', 'color'],
          'circle-opacity': FADED,
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-opacity': FADED,
          'circle-stroke-width': 3,
        }}
      />
      {labels ? (
        <Layer
          id="obstacle-labels"
          type="symbol"
          minzoom={13}
          filter={['get', 'reported']}
          layout={{
            'text-field': ['get', 'label'],
            'text-font': FONT,
            'text-size': tablet ? 16 : 13,
            'text-variable-anchor': ['top', 'bottom'],
            'text-radial-offset': 1.2,
            // Where labels collide, the newest report keeps its label.
            'symbol-sort-key': ['get', 'minutes'],
            'text-optional': true,
          }}
          paint={{
            'text-color': '#FFFFFF',
            'text-opacity': FADED,
            'text-halo-color': ['get', 'color'],
            'text-halo-width': 2,
          }}
        />
      ) : null}
    </GeoJSONSource>
  );
};
