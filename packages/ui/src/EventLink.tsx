import { EVENT_URL } from '@romp/shared/site';

/** Where people register for the event. */
export const EventLink = () => (
  <a href={EVENT_URL}>{EVENT_URL.replace('https://', '')}</a>
);
