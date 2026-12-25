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
import { groupActions } from '@/actions/groupActions';
import { clearOldPosition } from '@/actions/locationActions';
import { ApiError, api } from '@/services/api';
import { connectToGroup } from '@/services/groupSocket';
import { forgetGroup } from '@/services/location';
import { LiveContext } from './liveContext';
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
      onGroup: setGroup,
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
    if (!eventCode) return;
    const [groups, news] = await Promise.all([
      api.publishedGroups(),
      api.announcements(),
    ]);
    setPublishedGroups(groups);
    setAnnouncements(news);
  }, [eventCode]);

  useEffect(() => {
    if (!eventCode || !foreground) return undefined;

    const poll = () => {
      refresh().catch((error: unknown) => {
        // The organizers changed the code, so ask for the new one.
        if (error instanceof ApiError && error.status === 401)
          groupActions.setEventCode('').catch(console.warn);
        // Anything else is likely no signal: keep showing the last known data.
      });
    };

    poll();
    const timer = setInterval(poll, POLL_MS);

    return () => {
      clearInterval(timer);
    };
  }, [eventCode, foreground, refresh]);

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
      publishedGroups: publishedGroups.filter(
        ({ id }) => !hiddenGroups.includes(id),
      ),
      announcements,
      refresh,
    }),
    [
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
