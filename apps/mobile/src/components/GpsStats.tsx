import { Fact } from '@/components/MapFacts';
import { useGpsStats } from '@/hooks/useGpsStats';
import type { Whereabouts } from '@/model/trailMatch';

/** For finding out why a position is wrong. Goes inside `MapFacts`. */
export const GpsStats = ({ where }: { where: Whereabouts }) =>
  useGpsStats(where).map((line) => <Fact key={line}>{line}</Fact>);
