import { formatMiles, lengthMiles } from '@/model/geo';
import {
  climbOf,
  endsOf,
  gradesOf,
  type Height,
  heightsAlong,
  steepness,
} from '@/model/hills';
import {
  describeAdded,
  directionLabels,
  trailWarnings,
} from '@/model/trailFacts';
import type { TrailProperties } from '@/model/trailMap';
import { useMapData } from '../mapData';
import { useViewState } from '../viewState';
import { TrailConditions } from './TrailConditions';
import styles from './TrailPanel.module.css';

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
      className={styles.chart}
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
  const { network } = useMapData();
  const trail = network.trails.find((candidate) => candidate.id === id);
  if (!trail) return null;
  const heights = heightsAlong(
    trail,
    network.profileStep,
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
      <div className={styles.ends}>
        <b>{start}</b>
        <b>{finish}</b>
      </div>
      <p className="muted">
        {`${climb} · Steepest about ${String(steepest)}% · Between ${tens(Math.min(...feet))} and ${tens(Math.max(...feet))} ft high`}
      </p>
    </>
  );
};

const MapHistory = ({ trail }: { trail: TrailProperties }) => {
  const { history } = useMapData();
  const added = describeAdded(trail, history[0]?.year ?? 0);
  const facts = [
    added,
    trail.mapYears.length > 1
      ? `Maps with it: ${trail.mapYears.join(', ')}`
      : null,
    trail.rerouted.length > 0 ? `Rerouted: ${trail.rerouted.join(', ')}` : null,
    trail.formerNames.length > 0
      ? `Also called: ${trail.formerNames.join(', ')}`
      : null,
  ].filter((fact) => fact !== null);

  return (
    <>
      <h3>On the map</h3>
      {facts.map((fact) => (
        <p key={fact} className="muted">
          {fact}
        </p>
      ))}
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
  const { layers, changeLayers } = useViewState();
  const { trails } = useMapData();
  const trail = trails.features.find(
    ({ properties }) => properties.id === trailId,
  );
  if (!trail) return null;
  const { name, direction, difficulty, notes } = trail.properties;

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
      {trailWarnings(trail.properties).map((warning) => (
        <p key={warning} className="warning">
          {warning}
        </p>
      ))}
      {notes ? <p className="muted">{notes}</p> : null}
      <Profile id={trailId} />
      {layers.threeD ? null : (
        <button
          type="button"
          onClick={() => {
            changeLayers({ threeD: true });
          }}
        >
          See in 3D
        </button>
      )}
      <TrailConditions trailId={trailId} />
      <MapHistory trail={trail.properties} />
    </section>
  );
};
