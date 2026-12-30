import { createFileRoute } from '@tanstack/react-router';
import { Roles } from '../components/organizer/Roles';

export const Route = createFileRoute('/organizer/roles')({ component: Roles });
