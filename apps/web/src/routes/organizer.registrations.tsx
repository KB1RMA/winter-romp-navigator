import { createFileRoute } from '@tanstack/react-router';
import { Registrations } from '../components/organizer/Registrations';

export const Route = createFileRoute('/organizer/registrations')({
  component: Registrations,
});
