import { createFileRoute } from '@tanstack/react-router';
import { OrganizerIndex } from '../components/Menu';

export const Route = createFileRoute('/organizer/')({
  component: OrganizerIndex,
});
