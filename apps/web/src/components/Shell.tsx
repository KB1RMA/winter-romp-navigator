import {
  CatchBoundary,
  Outlet,
  useMatchRoute,
  useNavigate,
} from '@tanstack/react-router';
import { lazy, Suspense } from 'react';
import { ViewStateProvider } from '../ViewStateProvider';
import { useViewState } from '../viewState';
import { MapFailed } from './Failed';
import { Icon } from './Icon';
import { AccountButton, Menu } from './Menu';
import styles from './Shell.module.css';
import { MapSkeleton } from './Skeletons';
import { Tabs } from './Tabs';
import { Button, ButtonLink, Unseen } from './ui';

const MapView = lazy(async () => ({
  default: (await import('./MapView')).MapView,
}));

/** The buttons that stay on the map. */
const Tools = () => {
  const onLayers = Boolean(useMatchRoute()({ to: '/layers' }));
  const { showAll, locating, toggleLocating } = useViewState();
  const navigate = useNavigate();

  return (
    <div data-tools className={styles.tools}>
      <Button
        look="round"
        aria-label="Map layers and 3D view"
        aria-pressed={onLayers}
        onClick={() => {
          void navigate({ to: onLayers ? '/' : '/layers' });
        }}
      >
        <Icon name="layers" />
      </Button>
      <Button look="round" aria-label="Show all trails" onClick={showAll}>
        <Icon name="area" />
      </Button>
      <Button
        look="round"
        aria-label="Show my location"
        aria-pressed={locating !== 'off'}
        onClick={toggleLocating}
      >
        <Icon name="locate" />
      </Button>
      <ButtonLink look="round" to="/drive" aria-label="Driving view">
        <Icon name="navigate" />
      </ButtonLink>
    </div>
  );
};

/** The map with the views over it, or an organizer's page. */
export const Shell = () => {
  const matches = useMatchRoute();

  // The organizer tools are pages of their own, with no map to draw.
  if (matches({ to: '/organizer', fuzzy: true })) return <Outlet />;

  // The driving view has the whole screen, and a button that closes it.
  const driving = Boolean(matches({ to: '/drive' }));

  return (
    <ViewStateProvider>
      <main className={styles.shell}>
        <Unseen as="h1">Trail map</Unseen>
        <div data-stage={driving ? 'drive' : ''} className={styles.stage}>
          <CatchBoundary getResetKey={() => 'map'} errorComponent={MapFailed}>
            <Suspense fallback={<MapSkeleton />}>
              <MapView />
            </Suspense>
          </CatchBoundary>
          <div className={styles.overlay}>
            {driving ? null : (
              <>
                <div className={styles.corners}>
                  <Menu />
                  <AccountButton />
                </div>
                <Tools />
              </>
            )}
            <Outlet />
          </div>
        </div>
        {driving ? null : <Tabs />}
      </main>
    </ViewStateProvider>
  );
};
