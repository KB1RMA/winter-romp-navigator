import type { AskForAccess } from '@romp/shared';
import type { Context } from 'hono';
import { requireAllowedText } from '../guards';
import { askForAccess } from './access';
import { fail } from './fail';
import { notifyOfJoinRequest } from './notices';

/** Saves a request to join, from the app or the account page, and tells administrators of a new one. */
export const submitRequest = async (
  c: Pick<Context<{ Bindings: Env }>, 'env' | 'executionCtx'>,
  userId: string,
  profile: AskForAccess,
) => {
  if (profile.vehicle)
    requireAllowedText(profile.vehicle.model, profile.vehicle.color);
  const asked = await askForAccess(c.env.DB, userId, profile);
  if (!asked) throw fail(409, 'Your request was already answered');
  if (asked.isNew) c.executionCtx.waitUntil(notifyOfJoinRequest(c.env, userId));
};
