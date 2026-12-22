import type { GroupUpdate, Membership } from '@romp/shared';
import { ApiError, api } from '@/services/api';
import { forgetGroup } from '@/services/location';
import { getState, setState } from '@/storage/appState';

const enter = ({ group, memberId, token }: Membership) =>
  setState({
    session: { code: group.code, memberId, token },
    sharingUntil: null,
    lastSent: null,
  });

const currentSession = () => {
  const { session } = getState();
  if (!session) throw new Error("You're not in a group");

  return session;
};

/** Everything an attendee can do to their profile or group. */
export const groupActions = {
  setProfile: (changes: { name?: string; truck?: string }) =>
    setState({ profile: { ...getState().profile, ...changes } }),
  setEventCode: (eventCode: string) => setState({ eventCode }),
  verifyEventCode: async (eventCode: string) => {
    await api.checkEventCode(eventCode);
    await setState({ eventCode });
  },
  createGroup: async (name: string, tag: string) => {
    await enter(await api.createGroup({ name, tag }, getState().profile));
  },
  joinGroup: async (code: string) => {
    await enter(await api.joinGroup(code, getState().profile));
  },
  updateGroup: (changes: GroupUpdate) =>
    api.updateGroup(currentSession(), changes),
  leaveGroup: async () => {
    await api.leaveGroup(currentSession()).catch((error: unknown) => {
      // A 401 means the server has already forgotten us.
      if (!(error instanceof ApiError && error.status === 401)) throw error;
    });
    await forgetGroup();
  },
  forgetGroup,
};
