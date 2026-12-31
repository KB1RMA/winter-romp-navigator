import { CloseUpPack } from '@romp/shared';
import { useEffect, useSyncExternalStore } from 'react';
import {
  openShapes,
  type Picture,
  type Shapes,
} from '@/components/closeUpEngine';
import { toBytes } from '@/model/base64';
import { ApiError, call } from './api';

/**
 * A drone picture of the clearing, with its trucks and cabin as shapes that stand on the surveyed ground.
 * Only people who may have the trail map get it. See docs/web.md.
 */
export type CloseUp = Picture & Shapes & Pick<CloseUpPack, 'taken'>;

const load = async (): Promise<CloseUp> => {
  const pack = CloseUpPack.parse(await call<unknown>('GET', '/map/close-up'));
  const shapes = await openShapes(pack);

  return {
    ...shapes,
    taken: pack.taken,
    corners: pack.corners,
    picture: URL.createObjectURL(
      new Blob([toBytes(pack.picture)], { type: 'image/webp' }),
    ),
  };
};

type Answer = CloseUp | 'waiting' | 'none' | 'failed';

/** One for the page, so the map and the layer panel share a download. */
const held: { answer: Answer; asking: boolean } = {
  answer: 'waiting',
  asking: false,
};
const listeners = new Set<() => void>();

const settle = (answer: Answer) => {
  held.answer = answer;
  held.asking = false;
  listeners.forEach((listener) => {
    listener();
  });
};

/** Downloads it, unless it is here or on its way, or there is none. After a failure it tries again. */
export const askForCloseUp = () => {
  if (held.asking) return;
  if (held.answer !== 'waiting' && held.answer !== 'failed') return;
  held.asking = true;
  load().then(settle, (error: unknown) => {
    settle(
      error instanceof ApiError && error.status === 404 ? 'none' : 'failed',
    );
  });
};

const listen = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

/** The close-up, or why it is not here. Asks for it each time it starts to be wanted. */
export const useCloseUp = (wanted: boolean) => {
  const answer = useSyncExternalStore(listen, () => held.answer);

  useEffect(() => {
    if (wanted) askForCloseUp();
  }, [wanted]);

  return answer;
};
