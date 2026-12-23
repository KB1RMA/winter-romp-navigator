import { ReliefMap } from '@/components/ReliefMap';
import { useLive } from '@/hooks/liveContext';
import { useAppState } from '@/hooks/useAppState';
import {
  type HillScale,
  otherTrucks,
  practiceOthers,
} from '@/model/reliefScene';
import type { Fix } from '@/model/trailMatch';

type Props = {
  fix: Fix | null;
  /** The way the truck points, or null until it has moved. */
  course: number | null;
  /** False once the position is too old or inaccurate to call current. */
  current: boolean;
  trailId: string | null;
  now: number;
  /** Made-up trucks in a practice drive. Null shows the real group. */
  practiceTrucks: { number: number; lon: number; lat: number }[] | null;
  /** North at the top, instead of the way the truck points. */
  northUp: boolean;
  hillScale: HillScale;
  measuring?: boolean;
  covered?: { top: number; right: number; bottom: number; left: number };
  onTap?: () => void;
  onTurn?: (bearing: number, pitch: number) => void;
};

/**
 * The land in 3D from just behind the truck. Takes what `useDrive` returns, as `DriveMap` does, so the driving view can
 * offer it in place of the flat map.
 */
export const ReliefDrive = ({
  fix,
  course,
  current,
  trailId,
  now,
  practiceTrucks,
  northUp,
  ...map
}: Props) => {
  const { session } = useAppState();
  const { group } = useLive();

  return (
    <ReliefMap
      {...map}
      view={{
        kind: 'follow',
        northUp,
        trailId,
        truck: fix && { lon: fix.lon, lat: fix.lat, course, current },
      }}
      others={
        practiceTrucks
          ? practiceOthers(practiceTrucks)
          : otherTrucks(
              (group?.members ?? []).filter(
                ({ id }) => id !== session?.memberId,
              ),
              now,
            )
      }
    />
  );
};
