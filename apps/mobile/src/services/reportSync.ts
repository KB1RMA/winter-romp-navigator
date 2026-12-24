import {
  photosWanted,
  removeReport,
  takeFeed,
  type Task,
  taskDone,
  taskRefused,
  tasks,
} from '@/model/reports';
import { accountReady, getAccountState } from '@/storage/accountState';
import { getState, ready } from '@/storage/appState';
import {
  changeReports,
  getReportState,
  reportsReady,
} from '@/storage/reportStore';
import { ApiError, needsSignIn } from './api';
import { reportApi } from './reportApi';
import { deletePhoto, photoFile } from './reportPhotos';

const send = async (task: Task): Promise<string | null> => {
  switch (task.type) {
    case 'report':
      return (await reportApi.save(task.id, task.report)).obstacleId;

    case 'photo': {
      const photo = photoFile(task.id);
      if (!photo.exists) throw new ApiError('The photo is gone', 400);
      await reportApi.sendPhoto(task.id, photo);

      return null;
    }

    case 'delete':
      await reportApi.remove(task.id);

      return null;
    case 'confirm':
      await reportApi.confirm(task.id, task.at);

      return null;
    case 'flag':
      await reportApi.flag(task.id);

      return null;
    case 'block':
      await reportApi.block(task.id);

      return null;
  }
};

/** Answers that would be the same however often it is sent. */
const REFUSED = [400, 404, 409];

/** Whether it is worth trying the next one now. */
const attempt = async (task: Task) => {
  try {
    const obstacleId = await send(task);
    await changeReports((state) => taskDone(state, task, obstacleId));

    return true;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;

    if (REFUSED.includes(error.status)) {
      const { message, status } = error;
      await changeReports((state) =>
        taskRefused(state, task, { message, missing: status === 404 }),
      );

      return true;
    }

    // Every other one would get the same answer until they sign in.
    if (needsSignIn(error)) return false;

    // No access to this one, or no storage for photos: the rest may still go.
    return error.status === 403 || (task.type === 'photo' && error.status > 0);
  }
};

const sendAll = async (tried: readonly string[] = []): Promise<void> => {
  const task = tasks(getReportState()).find(({ key }) => !tried.includes(key));
  if (task && (await attempt(task))) await sendAll([...tried, task.key]);
};

const syncPhotos = async () => {
  const { fetch, remove } = photosWanted(getReportState());
  remove.forEach(deletePhoto);
  if (remove.length > 0)
    await changeReports((state) => ({
      ...state,
      photos: state.photos.filter((id) => !remove.includes(id)),
    }));
  // One at a time, so a weak signal still brings in some of them.
  await fetch.reduce(async (before, id) => {
    await before;
    await reportApi.fetchPhoto(id, photoFile(id));
    await changeReports((state) => ({
      ...state,
      photos: [...new Set([...state.photos, id])],
    }));
  }, Promise.resolve());
};

let photos: Promise<void> | null = null;

/** Apart from the reports, which must not wait for a slow photo. */
const startPhotos = () => {
  photos ??= syncPhotos()
    .catch(() => {
      // Likely no signal: the next check tries again.
    })
    .finally(() => {
      photos = null;
    });
};

const syncOnce = async () => {
  await sendAll();
  const feed = await reportApi.feed(getReportState().feed?.version ?? null);
  if (feed) await changeReports((state) => takeFeed(state, feed));
  startPhotos();
};

let running: Promise<void> | null = null;
let asked = 0;

const run = async (): Promise<void> => {
  const before = asked;
  await syncOnce();
  // Something was added while this was busy.
  if (asked !== before) await run();
};

/** Sends what is waiting, then gets the latest. One at a time, so nothing goes out twice. */
export const syncReports = async () => {
  await Promise.all([ready, accountReady, reportsReady]);
  if (!getState().eventCode || !getAccountState().token) return;
  asked += 1;
  running ??= run().finally(() => {
    running = null;
  });
  await running;
};

/**
 * Deletes everything this device reported, before its account goes: nothing can be deleted
 * without one. Fails unless all of it is gone, or never arrived.
 */
export const takeBackReports = async () => {
  await reportsReady;
  await changeReports((state) =>
    state.own.reduce((before, { id }) => removeReport(before, id), state),
  );
  // Whatever is on its way could arrive after its deletion.
  await running?.catch(() => undefined);

  // One at a time, not all at once, which the server would take for a flood.
  await tasks(getReportState())
    .filter(({ type }) => type === 'delete')
    .reduce(async (before, task) => {
      await before;
      await send(task).catch((error: unknown) => {
        if (!(error instanceof ApiError) || error.status !== 404) throw error;
      });
      await changeReports((state) => taskDone(state, task, null));
    }, Promise.resolve());
};
