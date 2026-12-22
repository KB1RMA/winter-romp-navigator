const JULY = 6;

/** The event is in February. From July 1, everything is about the next one. */
export const eventYear = (now = new Date()) =>
  now.getUTCFullYear() + (now.getUTCMonth() >= JULY ? 1 : 0);
