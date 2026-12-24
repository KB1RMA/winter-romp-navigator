import { Layer } from '@maplibre/maplibre-react-native';
import type { ComponentProps } from 'react';
import type { LayerSpecification } from 'maplibre-gl';

/** Layers from `model/mapStyle` on a flat map. */
export const MapLayerList = ({
  layers,
  labels,
  hidden = [],
}: {
  layers: LayerSpecification[];
  /** False without the bundled font, when text cannot be drawn. */
  labels: boolean;
  /** Ids of layers switched off. Hidden, not removed: one added again later would cover those above. */
  hidden?: string[];
}) =>
  layers
    .filter(
      (layer) => labels || !JSON.stringify(layer).includes('"text-field"'),
    )
    .map((layer) => {
      // The two engines read the same style spec but type it separately.
      const props = {
        ...layer,
        layout: {
          ...('layout' in layer ? layer.layout : {}),
          visibility: hidden.includes(layer.id) ? 'none' : 'visible',
        },
      } as unknown as ComponentProps<typeof Layer>;

      return <Layer key={layer.id} {...props} />;
    });
