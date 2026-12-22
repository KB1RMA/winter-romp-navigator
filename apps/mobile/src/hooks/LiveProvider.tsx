import type { Announcement, GroupState, PublishedGroup } from '@romp/shared';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { groupActions } from '@/actions/groupActions';
import { ApiError, api } from '@/services/api';
import { connectToGroup } from '@/services/groupSocket';
import { forgetGroup } from '@/services/location';
import { LiveContext } from './liveContext';
import { useAppState } from './useAppState';
import { useForeground } from './useForeground';

const POLL_MS = 15_000;
/** Someone is standing there waiting to be let in. */
const REQUEST_POLL_MS = 3_000;

/** Everything that arrives from the server while the app is open. */
export const LiveProvider = ({ children }: { children: ReactNode }) => {
  const { session, eventCode, joinRequest } = useAppState();
  const waiting = joinRequest?.status === 'pending';
  const foreground = useForeground();
  const [group, setGroup] = useState<GroupState | null>(null);
  const [connected, setConnected] = useState(false);
  const [publishedGroups, setPublishedGroups] = useState<PublishedGroup[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  useEffect(() => {
    if (!session || !foreground) return undefined;
    const disconnect = connectToGroup(session, {
      onGroup: setGroup,
      onConnected: setConnected,
      onClosed: () => {
        forgetGroup().catch(console.warn);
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

  const live = useMemo(
    () => ({
      // A group left behind must not linger on screen.
      group: session && group?.code === session.code ? group : null,
      connected,
      publishedGroups,
      announcements,
      refresh,
    }),
    [session, group, connected, publishedGroups, announcements, refresh],
  );

  return <LiveContext value={live}>{children}</LiveContext>;
};
