import { createFileRoute, Navigate, useNavigate } from '@tanstack/react-router';
import { mapData } from '../mapData';
import { HistoryPanel } from '../components/HistoryPanel';
import { HistorySkeleton } from '../components/Skeletons';

const Year = () => {
  const { year } = Route.useParams();
  const navigate = useNavigate();
  const map = mapData.history.find(
    (candidate) => String(candidate.year) === year,
  );
  if (!map) return <Navigate to="/history" replace />;

  return (
    <HistoryPanel
      year={map.year}
      onYear={(chosen) => {
        void navigate({
          to: '/history/$year',
          params: { year: String(chosen) },
          replace: true,
        });
      }}
    />
  );
};

export const Route = createFileRoute('/history/$year')({
  pendingComponent: HistorySkeleton,
  component: Year,
});
