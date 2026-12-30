import {
  CatchBoundary,
  createRootRoute,
  Link,
  Outlet,
  useMatchRoute,
  useNavigate,
} from '@tanstack/react-router';
import { lazy, Suspense } from 'react';
import { MapFailed } from '../components/Failed';
import { Icon } from '../components/Icon';
import { AccountButton, Menu } from '../components/Menu';
import { MapSkeleton } from '../components/Skeletons';
import { ViewStateProvider } from '../ViewStateProvider';
import { useViewState } from '../viewState';
import { WaitingProvider } from '../WaitingProvider';

const MapView = lazy(async () => ({
  default: (await import('../components/MapView')).MapView,
}));

/** The app's tabs. Scout is left to the phone, which is what gets driven down a trail. */
const Tabs = () => {
  const matches = useMatchRoute();
  const trails = Boolean(matches({ to: '/trails' }));
  const groups = Boolean(matches({ to: '/groups' }));
  const news = Boolean(matches({ to: '/news' }));
  const tabs = [
    {
      to: '/',
      label: 'Map',
      icon: 'map',
      on: !(trails || groups || news),
    },
    { to: '/trails', label: 'Trails', icon: 'list', on: trails },
    { to: '/groups', label: 'Group', icon: 'group', on: groups },
    { to: '/news', label: 'News', icon: 'news', on: news },
  ] as const;

  return (
    <nav className="tabbar">
      {tabs.map(({ to, label, icon, on }) => (
        <Link
          key={to}
          to={to}
          // Only the tab chosen below is current: a trail's own page belongs to the map.
          activeOptions={{ exact: true }}
          aria-current={on ? 'page' : undefined}
        >
          <Icon name={icon} />
          {label}
        </Link>
      ))}
    </nav>
  );
};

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
      <main>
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
    <WaitingProvider>
      <Shell />
    </WaitingProvider>
  ),
});
