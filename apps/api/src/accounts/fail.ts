import { HTTPException } from 'hono/http-exception';

/** Lets the app tell apart answers with the same status. */
export type Reason = 'sign-in' | 'pending';

export const fail = (
  status: 400 | 401 | 403 | 404 | 409 | 429 | 503,
  message: string,
  reason?: Reason,
) => new HTTPException(status, { message, cause: reason });
