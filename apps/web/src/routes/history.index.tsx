import { createFileRoute, Navigate } from '@tanstack/react-router';
import { mapData } from '../mapData';
import { HistorySkeleton } from '../components/Skeletons';

/** Goes to the newest year. Done while rendering, so the trail data stays out of the first chunk. */
const Newest = () => (
  <Navigate
    to="/history/$year"
    params={{ year: String(mapData.history.at(-1)?.year) }}
    replace
  />
);

export const Route = createFileRoute('/history/')({
  pendingComponent: HistorySkeleton,
  component: Newest,
});
