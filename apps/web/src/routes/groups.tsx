import { createFileRoute } from '@tanstack/react-router';
import { Groups } from '../components/Groups';

export const Route = createFileRoute('/groups')({ component: Groups });
