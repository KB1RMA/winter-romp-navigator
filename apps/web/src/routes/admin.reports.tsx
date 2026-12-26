import { createFileRoute } from '@tanstack/react-router';
import { Reports } from '../components/admin/Reports';

export const Route = createFileRoute('/admin/reports')({ component: Reports });
