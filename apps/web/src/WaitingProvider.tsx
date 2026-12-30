import { isWaiting, type PendingUser } from '@romp/shared';
import { useRouter } from '@tanstack/react-router';
import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import { waitingLabel } from '@/model/people';
import { call } from './api';
import { useAccount } from './useAccount';
import { useResource } from './useResource';
import { WaitingContext } from './waiting';

const POLL_MS = 30_000;
/** As in index.html. */
const TITLE = 'No Whining trail map';

/** Only while a tab is open: the site sends nothing to a closed browser. */
const notify = (count: number, open: () => void) => {
  if (!('Notification' in window) || Notification.permission !== 'granted')
    return;

  try {
    const notice = new Notification(waitingLabel(count), {
      tag: 'access-request',
    });

    notice.onclick = () => {
      window.focus();
      open();
    };
  } catch {
    // Some phones allow these only from a service worker. The menu still says so.
  }
};

export const WaitingProvider = ({ children }: { children: ReactNode }) => {
  const router = useRouter();
  const account = useAccount().data;
  const manages = account?.permissions?.includes('people') ?? false;
  const { data, error, reload } = useResource(
    manages ? 'waiting' : 'nobody-waiting',
    () =>
      manages
        ? call<PendingUser[]>('GET', '/admin/access-requests')
        : Promise.resolve([]),
    manages ? POLL_MS : 0,
  );
  const pending = data?.filter(isWaiting) ?? [];
  const ids = pending.map(({ userId }) => userId).join(' ');
  /** Who was waiting last time, so that only someone new is announced. */
  const seenRef = useRef<Set<string> | null>(null);
  const loaded = manages && data !== undefined;
  const wanted = account?.notifications?.joinRequests ?? true;

  useEffect(() => {
    if (!loaded) return;
    const now = ids ? ids.split(' ') : [];
    const seen = seenRef.current;
    seenRef.current = new Set(now);
    // The menu covers whoever was already waiting when the page opened.
    if (wanted && seen && now.some((id) => !seen.has(id)))
      notify(now.length, () => {
        void router.navigate({ to: '/organizer/requests' });
      });
  }, [loaded, wanted, ids, router]);

  const count = pending.length;
  // As the app does on its icon, for those who want to hear of requests.
  const inTitle = wanted ? count : 0;

  useEffect(() => {
    document.title = inTitle > 0 ? `(${String(inTitle)}) ${TITLE}` : TITLE;
  }, [inTitle]);

  const waiting = useMemo(
    () => ({ requests: data, error, reload, count }),
    [data, error, reload, count],
  );

  return <WaitingContext value={waiting}>{children}</WaitingContext>;
};
