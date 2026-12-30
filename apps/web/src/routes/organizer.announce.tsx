import { createFileRoute } from '@tanstack/react-router';
import { Announce } from '../components/organizer/Announce';

export const Route = createFileRoute('/organizer/announce')({
  component: Announce,
});
