import type {
  Announcement,
  GroupState,
  Member,
  PendingUser,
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
import { api, needsAccountCheck } from '@/services/api';
import { connectToGroup } from '@/services/groupSocket';
import { forgetGroup } from '@/services/location';
import { onNoticeReceived } from '@/services/push';
import { LiveContext } from './liveContext';
import { useAccount, useManagesPeople } from './useAccount';
import { useAppState } from './useAppState';
import { useForeground } from './useForeground';
import { useIconCount } from './useIconCount';

const POLL_MS = 15_000;
/** Someone is standing there waiting to be let in. */
const REQUEST_POLL_MS = 3_000;
const SIMULATED_MEMBERS_POLL_MS = 5_000;
const ACCESS_REQUESTS_POLL_MS = 30_000;

/** Everything that arrives from the server while the app is open. */
export const LiveProvider = ({ children }: { children: ReactNode }) => {
  const { session, joinRequest, hiddenGroups, positionToClear, profile } =
    useAppState();
  const { account, signedIn, allowed } = useAccount();
  const waiting = joinRequest?.status === 'pending';
  const foreground = useForeground();
  const [group, setGroup] = useState<GroupState | null>(null);
  const [connected, setConnected] = useState(false);
  const [publishedGroups, setPublishedGroups] = useState<PublishedGroup[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [simulatedMembers, setSimulatedMembers] = useState<Member[]>([]);
  const simulating = publishedGroups.some(({ simulated }) => simulated);
  const managesPeople = useManagesPeople();
  const [accessRequests, setAccessRequests] = useState<PendingUser[] | null>(
    null,
  );
  const [accessProblem, setAccessProblem] = useState<string | null>(null);

  useIconCount(accessRequests);

  // Or the next administrator to sign in here would see the last one's list.
  useEffect(() => {
    if (!managesPeople) return undefined;

    return () => {
      setAccessRequests(null);
      setAccessProblem(null);
    };
  }, [managesPeople]);

  const refreshAccessRequests = useCallback(() => {
    if (!managesPeople) return;
    accountActions
      .accessRequests()
      .then((requests) => {
        setAccessRequests(requests);
        setAccessProblem(null);
      })
      .catch((error: unknown) => {
        setAccessProblem(
          error instanceof Error ? error.message : 'Something went wrong',
        );
      });
  }, [managesPeople]);

  useEffect(() => {
    if (!managesPeople || !foreground) return undefined;

    refreshAccessRequests();
    const timer = setInterval(refreshAccessRequests, ACCESS_REQUESTS_POLL_MS);
    const stop = onNoticeReceived('access-request', refreshAccessRequests);

    return () => {
      clearInterval(timer);
      stop();
    };
  }, [managesPeople, foreground, refreshAccessRequests]);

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
    if (!allowed) return;
    const [groups, news] = await Promise.all([
      api.publishedGroups(),
      api.announcements(),
    ]);
    setPublishedGroups(groups);
    setAnnouncements(news);
  }, [allowed]);

  useEffect(() => {
    if (!allowed || !foreground) return undefined;

    const poll = () => {
      refresh().catch((error: unknown) => {
        // The sign-in or approval ended. Asking about the account notices.
        if (needsAccountCheck(error))
          accountActions.refresh().catch(console.log);
        // Anything else is likely no signal: keep showing the last known data.
      });
    };

    poll();
    const timer = setInterval(poll, POLL_MS);

    return () => {
      clearInterval(timer);
    };
  }, [allowed, foreground, refresh]);

  useEffect(() => {
    if (!waiting || !allowed || !foreground) return undefined;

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
  }, [waiting, allowed, foreground]);

  // What the group shows for this truck, once it has arrived.
  const shownTruck =
    session && group?.code === session.code
      ? group.members.find(({ id }) => id === session.memberId)?.truck
      : undefined;
  // Differs after a change, or after being let in with a request sent before one.
  const truckToSend =
    signedIn &&
    account?.vehicle &&
    shownTruck !== undefined &&
    shownTruck !== profile.truck
      ? profile.truck
      : null;

  useEffect(() => {
    if (truckToSend === null || !foreground) return undefined;

    const send = () => {
      groupActions.updateTruck(truckToSend).catch(() => {
        // Likely no signal: the next try sends it.
      });
    };

    send();
    const timer = setInterval(send, POLL_MS);

    return () => {
      clearInterval(timer);
    };
  }, [truckToSend, foreground]);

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
      accessRequests: managesPeople ? accessRequests : null,
      accessProblem: managesPeople ? accessProblem : null,
      refreshAccessRequests,
    }),
    [
      managesPeople,
      accessRequests,
      accessProblem,
      refreshAccessRequests,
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
