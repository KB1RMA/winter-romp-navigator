import { createFileRoute } from '@tanstack/react-router';
import { Place } from '../components/Place';

const Page = () => <Place id={Route.useParams().placeId} />;

export const Route = createFileRoute('/places/$placeId')({ component: Page });
