import type { Condition } from '@romp/shared';
import { randomUUID } from 'expo-crypto';
import type { LngLat } from '@/model/geo';
import { type Obstacle, toReported } from '@/model/obstacles';
import {
  addReport,
  block,
  confirm,
  editReport,
  flag,
  photoAdded,
  removeReport,
} from '@/model/reports';
import { feelSaved } from '@/services/haptics';
import { reportApi } from '@/services/reportApi';
import { choosePhoto, recoverPhoto, takePhoto } from '@/services/reportPhotos';
import { syncReports } from '@/services/reportSync';
import {
  changeReports,
  getReportState,
  reportsReady,
} from '@/storage/reportStore';

export { findSpot } from '@/services/reportSpot';

/** Without waiting: everything is saved here first, and goes out when there is signal. */
const syncSoon = () => {
  syncReports().catch(() => {
    // Likely no signal: `useReportSync` keeps trying.
  });
};

/** A place someone is adding, before anyone has named it. */
export const newSpot = (point: LngLat): Obstacle => ({
  id: randomUUID(),
  name: '',
  point,
  onMap: false,
  reports: [],
});

const addPhoto = async (id: string, pick: (id: string) => Promise<boolean>) => {
  await changeReports((state) => ({ ...state, photoFor: id }));

  try {
    if (await pick(id)) await changeReports((state) => photoAdded(state, id));
  } finally {
    await changeReports((state) => ({ ...state, photoFor: null }));
  }

  syncSoon();
};

export const reportActions = {
  sync: syncReports,
  noticeSeen: () => changeReports((state) => ({ ...state, noticeSeen: true })),
  /** Returns the report's id, to add a note or photo to later. */
  report: async (obstacle: Obstacle, condition: Condition, at: number) => {
    const id = randomUUID();
    await changeReports((state) =>
      addReport(state, id, {
        obstacle: toReported(obstacle),
        condition,
        note: '',
        at,
      }),
    );
    feelSaved();
    syncSoon();

    return id;
  },
  edit: async (id: string, changes: { note: string; name: string }) => {
    await changeReports((state) => editReport(state, id, changes));
    syncSoon();
  },
  takePhoto: (id: string) => addPhoto(id, takePhoto),
  choosePhoto: (id: string) => addPhoto(id, choosePhoto),
  /** For a photo taken just before Android closed the app. */
  recoverPhoto: async () => {
    await reportsReady;
    const { photoFor } = getReportState();
    if (photoFor) await addPhoto(photoFor, recoverPhoto);
  },
  remove: async (id: string) => {
    await changeReports((state) => removeReport(state, id));
    syncSoon();
  },
  confirm: async (id: string) => {
    await changeReports((state) => confirm(state, id, Date.now()));
    syncSoon();
  },
  flag: async (id: string) => {
    await changeReports((state) => flag(state, id, Date.now()));
    syncSoon();
  },

  /** Hides it, and everything else by whoever wrote it. */
  block: async (id: string) => {
    await changeReports((state) => block(state, id, Date.now()));
    syncSoon();
  },

  // Organizers
  keep: (key: string, id: string) => reportApi.keep(key, id),
  removeAny: async (key: string, id: string) => {
    await reportApi.removeAny(key, id);
    syncSoon();
  },
};
