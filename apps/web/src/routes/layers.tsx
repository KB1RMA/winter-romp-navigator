import { createFileRoute } from '@tanstack/react-router';
import { LayerPanel } from '../components/LayerPanel';
import { useViewState } from '../viewState';

const Layers = () => {
  const { layers, hillScale, changeLayers, changeHills } = useViewState();

  return (
    <LayerPanel
      layers={layers}
      hillScale={hillScale}
      onLayers={changeLayers}
      onHills={changeHills}
    />
  );
};

export const Route = createFileRoute('/layers')({ component: Layers });
