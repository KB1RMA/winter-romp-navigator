import { createFileRoute } from '@tanstack/react-router';
import { OrganizerLinks } from '../components/Menu';

const Tools = () => (
  <nav className="menu-links" aria-label="Organizer tools">
    <OrganizerLinks />
  </nav>
);

export const Route = createFileRoute('/organizer/')({ component: Tools });
