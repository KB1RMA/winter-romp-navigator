import {
  changeColors,
  changeLabels,
  changesIn,
  describeChange,
} from '@/model/trailHistory';
import { mapData } from '../mapData';

export const HistoryPanel = ({
  year,
  onYear,
}: {
  year: number;
  onYear: (year: number) => void;
}) => {
  const map = mapData.history.find((candidate) => candidate.year === year);
  if (!map) return null;
  const changes = map.comparedTo === null ? [] : changesIn(map);

  return (
    <section className="panel" aria-label="Map history">
      <div className="row">
        {mapData.history.map((candidate) => (
          <button
            key={candidate.year}
            type="button"
            aria-pressed={candidate.year === year}
            onClick={() => {
              onYear(candidate.year);
            }}
          >
            {candidate.year}
          </button>
        ))}
      </div>
      <p className="warning">{`The ${String(year)} map, without one-way arrows. Don't drive by it.`}</p>
      <p className="muted">
        {map.comparedTo === null
          ? 'The earliest map, so there is nothing to compare.'
          : `${changes.length ? 'Changes' : 'No changes'} from ${String(map.comparedTo)}`}
      </p>
      {changes.map(({ change, trails }) => (
        <div key={change}>
          <b>
            <i
              className="swatch"
              style={{ background: changeColors[change] }}
            />
            {changeLabels[change]}
          </b>
          <p className="muted">{trails.map(describeChange).join(', ')}</p>
        </div>
      ))}
    </section>
  );
};
