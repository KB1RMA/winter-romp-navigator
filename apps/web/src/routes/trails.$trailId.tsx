import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { TrailPanel } from '../components/TrailPanel';
import { TrailSkeleton } from '../components/Skeletons';

const Trail = () => {
  const { trailId } = Route.useParams();
  const navigate = useNavigate();

  return (
    <TrailPanel
      trailId={trailId}
      onClose={() => {
        void navigate({ to: '/' });
      }}
    />
  );
};

export const Route = createFileRoute('/trails/$trailId')({
  pendingComponent: TrailSkeleton,
  component: Trail,
});
