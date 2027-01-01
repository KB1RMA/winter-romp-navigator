import { ReliefMap } from '@/components/ReliefMap';
import type { DriveView } from '@/model/driveView';
import type { MapMarks } from '@/model/mapStyle';
import type { Fix } from '@/model/trailMatch';

type Props = {
  fix: Fix | null;
  /** The way the truck points, or null until it has moved. */
  course: number | null;
  /** False once the position is too old or inaccurate to call current. */
  current: boolean;
  trailId: string | null;
  marks: MapMarks;
  /** North at the top, instead of the way the truck points. */
  northUp: boolean;
  /** The driving view can also look around or show the whole area. */
  mode?: DriveView['mode'];
  /** Goes up to fit the whole area again. */
  restarts?: number;
  measuring?: boolean;
  statsTop?: number | null;
  covered?: { top: number; right: number; bottom: number; left: number };
  onTap?: () => void;
  onTurn?: (bearing: number, pitch: number) => void;
  /** Given where a drag may stop following. */
  onStopFollowing?: () => void;
  /** How far the driver has pinched and tilted away from the start, while following. */
  zoomBy?: number;
  pitchBy?: number;
  onAdjust?: (zoomBy: number, pitchBy: number) => void;
  /** Stay unseen until built, so the flat map underneath shows through. */
  seamless?: boolean;
};

/**
 * The land in 3D from just behind the truck. Takes what `useDrive` returns, as `DriveMap` does, so the driving view
 * offers it in place of the flat map.
 */
export const ReliefDrive = ({
  fix,
  course,
  current,
  trailId,
  northUp,
  mode = 'following',
  ...map
}: Props) => {
  const following = mode === 'following';
  const truck = fix && { lon: fix.lon, lat: fix.lat, course, current };

  return (
    <ReliefMap
      {...map}
      view={
        following
          ? { kind: 'follow', northUp, trailId, truck }
          : { kind: 'area' }
      }
      // A driver must never take a truck from the picture for one that is there.
      standing={false}
      selectedTrailId={trailId}
      own={following ? null : truck}
    />
  );
};
