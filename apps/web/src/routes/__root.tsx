import {
  CatchBoundary,
  createRootRoute,
  Outlet,
  useMatchRoute,
  useNavigate,
} from '@tanstack/react-router';
import { lazy, Suspense } from 'react';
import { AccountProvider } from '../AccountProvider';
import { MapFailed } from '../components/Failed';
import { Icon } from '../components/Icon';
import { AccountButton, Menu } from '../components/Menu';
import { MapSkeleton } from '../components/Skeletons';
import { Tabs } from '../components/Tabs';
import { ViewStateProvider } from '../ViewStateProvider';
import { useViewState } from '../viewState';
import { WaitingProvider } from '../WaitingProvider';

const MapView = lazy(async () => ({
  default: (await import('../components/MapView')).MapView,
}));

/** The buttons that stay on the map. */
const Tools = () => {
  const onLayers = Boolean(useMatchRoute()({ to: '/layers' }));
  const { showAll } = useViewState();
  const navigate = useNavigate();

  return (
    <div className="tools">
      <button
        type="button"
        className="round"
        aria-label="Map layers and 3D view"
        aria-pressed={onLayers}
        onClick={() => {
          void navigate({ to: onLayers ? '/' : '/layers' });
        }}
      >
        <Icon name="layers" />
      </button>
      <button
        type="button"
        className="round"
        aria-label="Show all trails"
        onClick={showAll}
      >
        <Icon name="area" />
      </button>
    </div>
  );
};

const Shell = () => {
  const matches = useMatchRoute();

  // The organizer tools are pages of their own, with no map to draw.
  if (matches({ to: '/organizer', fuzzy: true })) return <Outlet />;

  return (
    <ViewStateProvider>
      <main className="shell">
        <h1 className="unseen">Trail map</h1>
        <div className="stage">
          <CatchBoundary getResetKey={() => 'map'} errorComponent={MapFailed}>
            <Suspense fallback={<MapSkeleton />}>
              <MapView />
            </Suspense>
          </CatchBoundary>
          <div className="overlay">
            <div className="corners">
              <Menu />
              <AccountButton />
            </div>
            <Tools />
            <Outlet />
          </div>
        </div>
        <Tabs />
      </main>
    </ViewStateProvider>
  );
};

export const Route = createRootRoute({
  component: () => (
    <AccountProvider>
      <WaitingProvider>
        <Shell />
      </WaitingProvider>
    </AccountProvider>
  ),
});
