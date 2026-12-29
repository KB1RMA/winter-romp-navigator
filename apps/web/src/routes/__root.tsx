import {
  CatchBoundary,
  createRootRoute,
  Link,
  Outlet,
  retainSearchParams,
  useMatchRoute,
} from '@tanstack/react-router';
import { lazy, Suspense } from 'react';
import { Failed } from '../components/Failed';
import { MapSkeleton } from '../components/Skeletons';
import { waitingLabel } from '@/model/people';
import { ViewStateProvider } from '../ViewStateProvider';
import { useWaiting } from '../waiting';
import { WaitingProvider } from '../WaitingProvider';

const MapView = lazy(async () => ({
  default: (await import('../components/MapView')).MapView,
}));

/** `?view=3d` draws the hills, and stays while moving between views. */
type Search = { view?: '3d' | undefined };

const Shell = () => {
  const threeD = Route.useSearch().view === '3d';
  const matches = useMatchRoute();
  const onLayers = Boolean(matches({ to: '/layers' }));
  const inHistory = Boolean(matches({ to: '/history', fuzzy: true }));
  const { count } = useWaiting();

  // Moderation is a page of its own, with no map to load.
  if (matches({ to: '/admin', fuzzy: true })) return <Outlet />;

  return (
    <ViewStateProvider>
      <main>
        <CatchBoundary getResetKey={() => 'map'} errorComponent={Failed}>
          <Suspense fallback={<MapSkeleton />}>
            <MapView threeD={threeD} />
          </Suspense>
        </CatchBoundary>
        <nav>
          <Link
            to="."
            search={{ view: threeD ? undefined : '3d' }}
            aria-pressed={threeD}
            role="button"
          >
            3D
          </Link>
          <Link to={onLayers ? '/' : '/layers'} aria-pressed={onLayers}>
            Layers
          </Link>
          <Link to={inHistory ? '/' : '/history'} aria-pressed={inHistory}>
            History
          </Link>
          <Link to="/menu">
            Menu
            {count > 0 ? <span className="badge">{count}</span> : null}
          </Link>
        </nav>
        {count > 0 ? (
          <Link to="/admin/people" className="alert">
            {waitingLabel(count)}
          </Link>
        ) : null}
        <Outlet />
      </main>
    </ViewStateProvider>
  );
};

export const Route = createRootRoute({
  validateSearch: ({ view }: Record<string, unknown>): Search =>
    view === '3d' ? { view } : {},
  search: { middlewares: [retainSearchParams(['view'])] },
  component: () => (
    <WaitingProvider>
      <Shell />
    </WaitingProvider>
  ),
});
