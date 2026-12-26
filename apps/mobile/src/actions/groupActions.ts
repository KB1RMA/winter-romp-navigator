import type {
  GroupDetails,
  GroupUpdate,
  Membership,
  NearbyGroup,
} from '@romp/shared';
import { ApiError, api } from '@/services/api';
import { startSharing } from '@/actions/locationActions';
import { findNearbyFix, forgetGroup } from '@/services/location';
import { refreshPushToken } from '@/services/push';
import { getState, setState } from '@/storage/appState';
import { getReporterKey } from '@/storage/reportStore';

const enter = ({ group, memberId, token }: Membership) =>
  setState({
    session: { code: group.code, memberId, token },
    joinRequest: null,
    sharingUntil: null,
    lastSent: null,
  });

/** Nobody can be in two groups, and joining would lose the way back into the first. */
const requireNoGroup = () => {
  if (getState().session) throw new Error('Leave your current group first');
};

/** Also registers for announcements again, in case that failed at sign-in. */
const saveEventCode = async (eventCode: string) => {
  await setState({ eventCode });
  // Announcements must not hold anyone up. The next launch tries again.
  refreshPushToken().catch(console.warn);
};

/** Members stop seeing the request. If this fails, it runs out by itself. */
const withdrawRequest = async () => {
  const { joinRequest } = getState();
  if (joinRequest?.status !== 'pending') return;
  await api.cancelRequest(joinRequest).catch(console.warn);
};

const currentSession = () => {
  const { session } = getState();
  if (!session) throw new Error("You're not in a group");

  return session;
};

const openNearby = async () => {
  const session = currentSession();
  await api.openNearby(session, await findNearbyFix());
};

const problemWith = (step: () => Promise<unknown>): Promise<string | null> =>
  step().then(
    () => null,
    (error: unknown) =>
      error instanceof Error ? error.message : 'Something went wrong',
  );

/** Everything an attendee can do to their profile or group. */
export const groupActions = {
  setProfile: (changes: { name?: string; truck?: string }) =>
    setState({ profile: { ...getState().profile, ...changes } }),
  setEventCode: (eventCode: string) => setState({ eventCode }),
  verifyEventCode: async (eventCode: string) => {
    await api.checkEventCode(eventCode);
    await saveEventCode(eventCode);
  },
  createGroup: async (details: GroupDetails) => {
    requireNoGroup();
    const membership = await api.createGroup(details, getState().profile);
    await withdrawRequest();
    await enter(membership);
  },
  /** Switches on what was chosen for a new group. One failing does not stop the others. */
  openUp: async (chosen: {
    published: boolean;
    share: boolean;
    nearby: boolean;
  }) => {
    // One after another, because the last two may both ask for location access.
    const problems = [
      chosen.published
        ? await problemWith(() =>
            api.updateGroup(currentSession(), { published: true }),
          )
        : null,
      chosen.share ? await problemWith(startSharing) : null,
      chosen.nearby ? await problemWith(openNearby) : null,
    ].filter((problem) => problem !== null);
    if (problems.length > 0)
      throw new Error(
        `Your group has started, but not everything is switched on. ${[...new Set(problems)].join(' ')}`,
      );
  },
  /** An invite carries its own event code, which is kept once it has worked. */
  joinGroup: async (code: string, invitedWith?: string) => {
    requireNoGroup();
    const eventCode = invitedWith ?? getState().eventCode;
    const membership = await api.joinGroup(code, getState().profile, eventCode);
    await withdrawRequest();
    await saveEventCode(eventCode);
    await enter(membership);
  },

  askToJoin: async ({ id, name }: Pick<NearbyGroup, 'id' | 'name'>) => {
    requireNoGroup();
    const position = await findNearbyFix();
    await withdrawRequest();
    const { token } = await api.askToJoin(id, getState().profile, position);
    await setState({
      joinRequest: { groupId: id, groupName: name, token, status: 'pending' },
    });
  },
  /** Looks whether a member has answered, and enters the group if they said yes. */
  checkRequest: async () => {
    const { joinRequest } = getState();
    if (joinRequest?.status !== 'pending') return;
    const answer = await api.joinStatus(joinRequest).catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404)
        return { status: 'expired' } as const;
      throw error;
    });
    // They may have given up, or asked another group, while this was on its way.
    if (getState().joinRequest?.token !== joinRequest.token) return;
    if (answer.status === 'admitted') await enter(answer.membership);
    else if (answer.status !== 'pending')
      await setState({
        joinRequest: { ...joinRequest, status: answer.status },
      });
  },
  /** Gives up waiting, or puts away an answer. */
  clearRequest: async () => {
    const withdrawn = withdrawRequest();
    await setState({ joinRequest: null });
    await withdrawn;
  },

  openNearby,
  closeNearby: () => api.closeNearby(currentSession()),
  admit: (requestId: string) => api.admit(currentSession(), requestId),
  decline: (requestId: string) => api.decline(currentSession(), requestId),

  /** Hides it here at once, and tells the server. Without signal they can report it again. */
  reportGroup: async (groupId: string) => {
    const { hiddenGroups } = getState();
    await api.flagGroup(groupId, await getReporterKey());
    await setState({ hiddenGroups: [...new Set([...hiddenGroups, groupId])] });
  },
  removeMember: (memberId: string) =>
    api.removeMember(currentSession(), memberId),

  // Organizers
  keepGroup: (key: string, groupId: string) => api.keepGroup(key, groupId),
  removeGroup: (key: string, groupId: string) => api.removeGroup(key, groupId),

  updateGroup: (changes: GroupUpdate) =>
    api.updateGroup(currentSession(), changes),
  leaveGroup: async () => {
    await api.leaveGroup(currentSession()).catch((error: unknown) => {
      // A 401 means the server has already forgotten us.
      if (!(error instanceof ApiError && error.status === 401)) throw error;
    });
    await forgetGroup({ removed: true });
  },
  forgetGroup: () => forgetGroup(),
};
