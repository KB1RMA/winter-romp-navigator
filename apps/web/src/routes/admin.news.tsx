import { createFileRoute } from '@tanstack/react-router';
import { News } from '../components/admin/News';

export const Route = createFileRoute('/admin/news')({ component: News });
