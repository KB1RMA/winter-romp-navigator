import { createFileRoute, Navigate } from '@tanstack/react-router';
import { history } from '@/model/trailHistory';
import { HistorySkeleton } from '../components/Skeletons';

/** Goes to the newest year. Done while rendering, so the trail data stays out of the first chunk. */
const Newest = () => (
  <Navigate
    to="/history/$year"
    params={{ year: String(history.at(-1)?.year) }}
    replace
  />
);

export const Route = createFileRoute('/history/')({
  pendingComponent: HistorySkeleton,
  component: Newest,
});
