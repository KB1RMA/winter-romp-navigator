import { createFileRoute } from '@tanstack/react-router';
import { Trucks } from '../components/organizer/Groups';

export const Route = createFileRoute('/organizer/trucks')({
  component: Trucks,
});
