import type { Announcement, GroupState, PublishedGroup } from '@romp/shared';
import { createContext, use } from 'react';

export type Live = {
  /** The attendee's own group, or null until it has loaded. */
  group: GroupState | null;
  connected: boolean;
  publishedGroups: PublishedGroup[];
  announcements: Announcement[];
  refresh: () => Promise<void>;
};

export const LiveContext = createContext<Live | null>(null);
LiveContext.displayName = 'LiveContext';

export const useLive = () => {
  const live = use(LiveContext);
  if (!live) throw new Error('useLive must be used inside LiveProvider');

  return live;
};
