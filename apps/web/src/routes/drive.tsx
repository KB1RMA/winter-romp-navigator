import { createFileRoute } from '@tanstack/react-router';
import { Drive } from '../components/Drive';

export const Route = createFileRoute('/drive')({ component: Drive });
