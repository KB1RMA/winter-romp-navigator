import { createFileRoute } from '@tanstack/react-router';
import { Requests } from '../components/organizer/Requests';

export const Route = createFileRoute('/organizer/requests')({
  component: Requests,
});
