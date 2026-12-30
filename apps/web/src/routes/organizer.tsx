import { createFileRoute } from '@tanstack/react-router';
import { Layout } from '../components/organizer/Layout';

export const Route = createFileRoute('/organizer')({ component: Layout });
