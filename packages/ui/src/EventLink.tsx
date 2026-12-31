import { EVENT_URL } from '../../shared/src/site.ts';

/** Where people register for the event. */
export const EventLink = () => (
  <a href={EVENT_URL}>{EVENT_URL.replace('https://', '')}</a>
);
