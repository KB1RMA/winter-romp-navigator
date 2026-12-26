import { createFileRoute } from '@tanstack/react-router';
import { Groups } from '../components/admin/Groups';

export const Route = createFileRoute('/admin/')({ component: Groups });
