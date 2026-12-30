import { createFileRoute } from '@tanstack/react-router';
import { People } from '../components/organizer/People';

export const Route = createFileRoute('/organizer/people')({
  component: People,
});
