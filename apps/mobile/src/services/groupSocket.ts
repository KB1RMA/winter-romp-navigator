import type { LiveMessage } from '@romp/shared';
import type { Session } from '@/storage/appState';
import { liveUrl } from './api';

const PING_MS = 25_000;
const SILENCE_MS = 60_000;
const MAX_RETRY_MS = 30_000;
/** The server closes with these when the member left or the group ended. */
const GROUP_CLOSED_CODES = [4001, 4002];

type Handlers = {
  onMessage: (message: LiveMessage) => void;
  onConnected: (connected: boolean) => void;
  onClosed: () => void;
};

/** Keeps a live connection to the group, reconnecting as needed. Returns a function that closes it for good. */
export const connectToGroup = (
  session: Session,
  { onMessage, onConnected, onClosed }: Handlers,
) => {
  let stopped = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let current: WebSocket | undefined;

  const open = (attempt: number) => {
    const socket = new WebSocket(liveUrl(session), ['romp', session.token]);
    current = socket;
    let heardAt = Date.now();
    let opened = false;
    // Dead zones often leave a socket half-open, so silence counts as disconnected.
    const heartbeat = setInterval(() => {
      if (Date.now() - heardAt > SILENCE_MS) socket.close();
      else if (socket.readyState === WebSocket.OPEN) socket.send('ping');
    }, PING_MS);

    socket.onopen = () => {
      opened = true;
      onConnected(true);
    };

    socket.onmessage = ({ data }) => {
      // Messages can still arrive after closing, and would overwrite the next connection's.
      if (stopped) return;
      heardAt = Date.now();
      if (data !== 'pong') onMessage(JSON.parse(data as string) as LiveMessage);
    };

    socket.onclose = ({ code }) => {
      clearInterval(heartbeat);
      if (stopped) return;
      onConnected(false);

      if (code && GROUP_CLOSED_CODES.includes(code)) {
        onClosed();

        return;
      }

      const nextAttempt = opened ? 0 : attempt + 1;
      retryTimer = setTimeout(
        () => {
          open(nextAttempt);
        },
        Math.min(1_000 * 2 ** nextAttempt, MAX_RETRY_MS),
      );
    };
  };

  open(0);

  return () => {
    stopped = true;
    clearTimeout(retryTimer);
    current?.close();
  };
};
