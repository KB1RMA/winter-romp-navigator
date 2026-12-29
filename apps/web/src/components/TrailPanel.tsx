import { formatMiles, lengthMiles } from '@/model/geo';
import {
  climbOf,
  endsOf,
  gradesOf,
  type Height,
  heightsAlong,
  steepness,
} from '@/model/hills';
import { type TrailProperties, trails } from '@/model/trailMap';
import { trailNetwork } from '@/model/trailNetwork';
import { TrailConditions } from './TrailConditions';

const directionLabels: Record<TrailProperties['direction'], string | null> = {
  'one-way': 'One-way',
  mixed: 'One-way in places',
  disputed: 'Direction unconfirmed',
  unmarked: null,
};

/** As in the app: climbs are warm and descents blue. */
const CLIMB = ['#8A9A83', '#F08C00', 'var(--climbSteep)'];
const DESCENT = ['#8A9A83', '#339AF0', 'var(--descentSteep)'];
const MIN_RANGE_FT = 60;
const WIDTH = 300;
const HEIGHT = 72;

const tens = (feet: number) => String(Math.round(feet / 10) * 10);

const Chart = ({
  heights,
  range,
  label,
}: {
  heights: Height[];
  range: number;
  label: string;
}) => {
  const feet = heights.map((point) => point.feet);
  const low = Math.min(...feet);
  const scale = (HEIGHT - 16) / Math.max(MIN_RANGE_FT, Math.max(...feet) - low);
  const x = (at: number) => (at / range) * WIDTH;
  const y = (value: number) => HEIGHT - 6 - (value - low) * scale;
  const grades = gradesOf(heights);

  return (
    <svg
      className="chart"
      viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      {heights.slice(1).map((to, index) => {
        const from = heights[index] ?? to;
        const grade = ((grades[index] ?? 0) + (grades[index + 1] ?? 0)) / 2;

        return (
          <path
            key={from.at}
            d={`M${String(x(from.at))} ${String(y(from.feet))} L${String(x(to.at))} ${String(y(to.feet))} V${String(HEIGHT)} H${String(x(from.at))} Z`}
            style={{ fill: (grade > 0 ? CLIMB : DESCENT)[steepness(grade)] }}
            fillOpacity={0.85}
          />
        );
      })}
    </svg>
  );
};

/** The whole trail from the side. Drawn the way a one-way trail runs; otherwise it says which end is which. */
const Profile = ({ id }: { id: string }) => {
  const trail = trailNetwork.trails.find((candidate) => candidate.id === id);
  if (!trail) return null;
  const heights = heightsAlong(
    trail,
    trailNetwork.profileStep,
    trail.oneWay ?? 'forward',
  );
  if (!heights) return <p className="muted">No height data for this trail</p>;
  const { up, down } = climbOf(heights);
  const feet = heights.map((height) => height.feet);
  const steepest = Math.round(Math.max(...gradesOf(heights).map(Math.abs)));
  const [start, finish] = trail.oneWay
    ? ['Start', 'End, going the one-way direction']
    : endsOf(trail.line);
  const climb = `Up about ${tens(up)} ft, down about ${tens(down)} ft`;

  return (
    <>
      <Chart
        heights={heights}
        range={trail.length}
        label={`Heights from ${start} to ${finish}. ${climb}`}
      />
      <div className="ends">
        <b>{start}</b>
        <b>{finish}</b>
      </div>
      <p className="muted">
        {`${climb} · Steepest about ${String(steepest)}% · Between ${tens(Math.min(...feet))} and ${tens(Math.max(...feet))} ft high`}
      </p>
    </>
  );
};

export const TrailPanel = ({
  trailId,
  onClose,
}: {
  trailId: string;
  onClose: () => void;
}) => {
  const trail = trails.features.find(
    ({ properties }) => properties.id === trailId,
  );
  if (!trail) return null;
  const { name, direction, difficulty, frozenOnly, unconfirmed, notes } =
    trail.properties;

  return (
    <section className="panel" aria-label={name}>
      <div className="heading">
        <h2>{name}</h2>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="muted">
        {[
          formatMiles(lengthMiles(trail.geometry.coordinates)),
          directionLabels[direction],
          difficulty,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {frozenOnly ? <p className="warning">Cross only when frozen</p> : null}
      {unconfirmed ? (
        <p className="warning">{`Last on the ${String(trail.properties.lastSeen ?? 2021)} map. It may not be open.`}</p>
      ) : null}
      {notes ? <p className="muted">{notes}</p> : null}
      <Profile id={trailId} />
      <TrailConditions trailId={trailId} />
    </section>
  );
};
