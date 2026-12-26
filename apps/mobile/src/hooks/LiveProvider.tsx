import type {
  Announcement,
  GroupState,
  Member,
  PublishedGroup,
} from '@romp/shared';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { accountActions } from '@/actions/accountActions';
import { groupActions } from '@/actions/groupActions';
import { clearOldPosition } from '@/actions/locationActions';
import { applyLive } from '@/model/liveGroup';
import { ApiError, api, needsSignIn } from '@/services/api';
import { connectToGroup } from '@/services/groupSocket';
import { forgetGroup } from '@/services/location';
import { LiveContext } from './liveContext';
import { useAccount } from './useAccount';
import { useAppState } from './useAppState';
import { useForeground } from './useForeground';

const POLL_MS = 15_000;
/** Someone is standing there waiting to be let in. */
const REQUEST_POLL_MS = 3_000;
const SIMULATED_MEMBERS_POLL_MS = 5_000;

/** Everything that arrives from the server while the app is open. */
export const LiveProvider = ({ children }: { children: ReactNode }) => {
  const { session, eventCode, joinRequest, hiddenGroups, positionToClear } =
    useAppState();
  const { signedIn } = useAccount();
  const waiting = joinRequest?.status === 'pending';
  const foreground = useForeground();
  const [group, setGroup] = useState<GroupState | null>(null);
  const [connected, setConnected] = useState(false);
  const [publishedGroups, setPublishedGroups] = useState<PublishedGroup[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [simulatedMembers, setSimulatedMembers] = useState<Member[]>([]);
  const simulating = publishedGroups.some(({ simulated }) => simulated);

  useEffect(() => {
    if (!session || !foreground) return undefined;
    const disconnect = connectToGroup(session, {
      onMessage: (message) => {
        setGroup((current) => applyLive(current, message));
      },
      onConnected: setConnected,
      onClosed: () => {
        forgetGroup({ removed: true }).catch(console.warn);
      },
    });

    return () => {
      disconnect();
      setConnected(false);
    };
  }, [session, foreground]);

  const refresh = useCallback(async () => {
    if (!eventCode || !signedIn) return;
    const [groups, news] = await Promise.all([
      api.publishedGroups(),
      api.announcements(),
    ]);
    setPublishedGroups(groups);
    setAnnouncements(news);
  }, [eventCode, signedIn]);

  useEffect(() => {
    if (!eventCode || !signedIn || !foreground) return undefined;

    const poll = () => {
      refresh().catch((error: unknown) => {
        // The organizers changed the code, so ask for the new one.
        if (error instanceof ApiError && error.status === 401)
          groupActions.setEventCode('').catch(console.warn);
        // The sign-in ended. Asking about the account notices, and forgets it.
        if (needsSignIn(error)) accountActions.refresh().catch(console.log);
        // Anything else is likely no signal: keep showing the last known data.
      });
    };

    poll();
    const timer = setInterval(poll, POLL_MS);

    return () => {
      clearInterval(timer);
    };
  }, [eventCode, signedIn, foreground, refresh]);

  useEffect(() => {
    if (!waiting || !eventCode || !foreground) return undefined;

    const check = () => {
      groupActions.checkRequest().catch(() => {
        // Likely no signal: the next check tries again.
      });
    };

    check();
    const timer = setInterval(check, REQUEST_POLL_MS);

    return () => {
      clearInterval(timer);
    };
  }, [waiting, eventCode, foreground]);

  // Sharing stopped without a signal, so the group may still show where this device was.
  useEffect(() => {
    if (!positionToClear || !foreground) return undefined;

    const clear = () => {
      clearOldPosition().catch(() => {
        // Likely no signal: the next check tries again.
      });
    };

    clear();
    const timer = setInterval(clear, POLL_MS);

    return () => {
      clearInterval(timer);
    };
  }, [positionToClear, foreground]);

  // They come apart from the group, because the server keeps them away from real members.
  useEffect(() => {
    if (!simulating || !session || !foreground) return undefined;
    let current = true;

    const poll = () => {
      api
        .simulatedMembers(session)
        .then((members) => {
          if (current) setSimulatedMembers(members);
        })
        .catch(() => {
          // Likely no signal: their positions show their age meanwhile.
        });
    };

    poll();
    const timer = setInterval(poll, SIMULATED_MEMBERS_POLL_MS);

    return () => {
      current = false;
      clearInterval(timer);
      setSimulatedMembers([]);
    };
  }, [simulating, session, foreground]);

  const live = useMemo(
    () => ({
      // A group left behind must not linger on screen.
      group:
        session && group?.code === session.code
          ? { ...group, members: [...group.members, ...simulatedMembers] }
          : null,
      connected,
      simulating,
      // Without a sign-in nothing updates these, so none may stay on the map.
      publishedGroups: signedIn
        ? publishedGroups.filter(({ id }) => !hiddenGroups.includes(id))
        : [],
      announcements: signedIn ? announcements : [],
      refresh,
    }),
    [
      signedIn,
      session,
      group,
      simulatedMembers,
      connected,
      simulating,
      publishedGroups,
      hiddenGroups,
      announcements,
      refresh,
    ],
  );

  return <LiveContext value={live}>{children}</LiveContext>;
};
