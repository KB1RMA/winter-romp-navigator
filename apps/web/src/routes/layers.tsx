import { createFileRoute } from '@tanstack/react-router';
import { LayerPanel } from '../components/LayerPanel';
import { useViewState } from '../viewState';

const Layers = () => {
  const threeD = Route.useSearch().view === '3d';
  const { layers, hillScale, changeLayers, changeHills } = useViewState();

  return (
    <LayerPanel
      layers={layers}
      threeD={threeD}
      hillScale={hillScale}
      onLayers={changeLayers}
      onHills={changeHills}
    />
  );
};

export const Route = createFileRoute('/layers')({ component: Layers });
