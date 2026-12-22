/** What the 3D view managed over about a second. */
export type Pace = {
  /** Frames the page could have drawn. Falls below the screen's usual 60 only when it cannot keep up. */
  fps: number;
  /** Frames in which the map was drawn again. None while nothing moves. */
  drawn: number;
  /** The longest wait between two frames, in milliseconds. */
  slowestMs: number;
};

/** Everything since measuring began, small enough to keep for hours. */
export type PaceLog = {
  latest: Pace | null;
  seconds: number;
  averageFps: number;
  worstFps: number;
  slowestMs: number;
  /** Seconds below 24 frames, where movement stops looking smooth. */
  roughSeconds: number;
};

const ROUGH_FPS = 24;

export const emptyPaceLog: PaceLog = {
  latest: null,
  seconds: 0,
  averageFps: 0,
  worstFps: Infinity,
  slowestMs: 0,
  roughSeconds: 0,
};

export const addPace = (log: PaceLog, pace: Pace): PaceLog => {
  const seconds = log.seconds + 1;

  return {
    latest: pace,
    seconds,
    averageFps: log.averageFps + (pace.fps - log.averageFps) / seconds,
    worstFps: Math.min(log.worstFps, pace.fps),
    slowestMs: Math.max(log.slowestMs, pace.slowestMs),
    roughSeconds: log.roughSeconds + (pace.fps < ROUGH_FPS ? 1 : 0),
  };
};

const megabytes = (bytes: number | null) =>
  bytes === null ? '?' : `${Math.round(bytes / 1_048_576)} MB`;

const duration = (seconds: number) =>
  seconds < 60
    ? `${seconds} s`
    : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;

/** Lines to read off the screen, or to photograph. */
export const describePace = (
  { latest, seconds, averageFps, worstFps, slowestMs, roughSeconds }: PaceLog,
  load: {
    appBytes: number | null;
    freeBytes: number | null;
    heat: string;
  } | null,
  /** Times the system stopped the web view and it had to start again. */
  restarts: number,
): string[] => [
  ...(latest
    ? [
        `${latest.fps} fps, ${latest.drawn} drawn, slowest ${latest.slowestMs} ms`,
        `Over ${duration(seconds)}: average ${Math.round(averageFps)}, worst ${worstFps} fps, slowest ${slowestMs} ms`,
        `Below ${ROUGH_FPS} fps for ${duration(roughSeconds)}`,
      ]
    : ['Measuring…']),
  ...(load
    ? [
        `App ${megabytes(load.appBytes)}, device has ${megabytes(load.freeBytes)} left`,
        `Heat: ${load.heat}`,
      ]
    : ['No memory readings in this build']),
  `3D view restarted ${restarts}×`,
];
