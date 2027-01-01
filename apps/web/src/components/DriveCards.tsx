import {
  describeAfter,
  describeNext,
  describePlace,
  describeTrail,
  describeTurn,
  formatAhead,
  labelPlace,
  type Line,
  sideLabels,
} from '@/model/driveText';
import type { Ahead, Turn } from '@/model/lookAhead';
import type { Whereabouts } from '@/model/trailMatch';
import { useMapData } from '../mapData';
import styles from './DriveCards.module.css';
import { Icon } from './Icon';
import { classes } from './ui/classes';

const Note = ({ line }: { line: Line }) => (
  <span className={classes(styles.note, styles[line.tone])}>{line.text}</span>
);

/** The trail the truck is on and what to know about it. Turns red when driving a one-way trail the wrong way. */
export const NowCard = ({
  where,
  ahead,
  problem,
  away,
}: {
  where: Whereabouts;
  ahead: Ahead | null;
  problem: string | null;
  /** Too far from every trail for "off trail" to mean much. */
  away: boolean;
}) => {
  const { network } = useMapData();
  const place = describePlace(network, where);
  const absent = away && where.status === 'off';
  const lost = problem !== null && where.status === 'waiting';
  const title = lost
    ? 'No location'
    : absent
      ? 'Not at the event'
      : place.title;
  const details = [
    place.detail,
    absent ? 'The map follows you once you are near the trails.' : null,
    // Phones offer browsers an approximate location, which never gets better.
    where.status === 'unsure' && where.reason === 'accuracy'
      ? 'If this stays, allow precise location for your browser.'
      : null,
    problem,
  ].filter((detail) => detail !== null);
  const wrongWay = ahead?.direction === 'against';

  return (
    <div
      data-card
      className={classes(
        styles.card,
        styles.now,
        where.status !== 'on' && styles.unknown,
        wrongWay && styles.wrong,
      )}
    >
      <span className={styles.label}>
        {absent || lost ? 'Your position' : labelPlace(where)}
      </span>
      {/* Only the title is announced: the age under it changes every second. */}
      <b className={styles.title} role="status">
        {title}
      </b>
      {details.map((detail) => (
        <span key={detail} className={styles.detail}>
          {detail}
        </span>
      ))}
      {ahead ? (
        <div role={wrongWay ? 'alert' : undefined} className={styles.notes}>
          {describeTrail(ahead).map((line) => (
            <Note key={line.text} line={line} />
          ))}
        </div>
      ) : null}
    </div>
  );
};

/** Degrees to turn an arrow that points up. */
const turns: Record<Turn['side'], number> = {
  ahead: 0,
  'slight-left': -40,
  left: -90,
  'sharp-left': -135,
  'slight-right': 40,
  right: 90,
  'sharp-right': 135,
};

const TurnRow = ({ turn }: { turn: Turn }) => {
  const { name, warning } = describeTurn(turn);
  const blocked = warning?.tone === 'danger';

  return (
    <li className={classes(styles.turn, turn.stays && styles.stays)}>
      <span
        className={classes(styles.arrow, blocked && styles.danger)}
        style={
          blocked ? undefined : { rotate: `${String(turns[turn.side])}deg` }
        }
      >
        <Icon name={blocked ? 'noEntry' : 'arrowUp'} />
      </span>
      <div>
        <b className={styles.name}>{name}</b>
        <div className={styles.notes}>
          <Note
            line={{
              text: `${sideLabels[turn.side]}${turn.stays ? ', stay on this trail' : ''}`,
              tone: 'normal',
            }}
          />
          {warning ? <Note line={warning} /> : null}
        </div>
      </div>
    </li>
  );
};

/** The next junction: how far, and every way out of it. Nothing when the trail is not known. */
export const NextCard = ({ ahead }: { ahead: Ahead | null }) => {
  if (!ahead) return null;
  const [next] = ahead.junctions;
  const after = describeAfter(ahead.junctions);

  return (
    <div data-card className={classes(styles.card, styles.next)}>
      <div className={styles.sign}>
        <span>{next ? 'Next junction in' : describeNext(ahead, next)}</span>
        {next ? (
          <b className={styles.distance}>{formatAhead(next.distance)}</b>
        ) : null}
      </div>
      {next ? (
        <ul className={styles.turns}>
          {next.turns.map((turn) => (
            <TurnRow
              key={`${turn.trails.map(({ id }) => id).join()}${String(turn.angle)}`}
              turn={turn}
            />
          ))}
        </ul>
      ) : null}
      {after ? <p className={styles.after}>{after}</p> : null}
    </div>
  );
};
