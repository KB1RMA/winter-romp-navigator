import { type MapLayers, photoYearOf, photoYears } from '@/model/mapLayers';
import { type HillScale, stepHillScale } from '@/model/reliefScene';
import { askForCloseUp, useCloseUp } from '../closeUp';
import { Icon, type IconName } from './Icon';
import styles from './LayerPanel.module.css';

const Choice = ({
  label,
  icon,
  checked,
  onClick,
}: {
  label: string;
  icon: IconName;
  checked: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    className={styles.choice}
    aria-pressed={checked}
    onClick={onClick}
  >
    <Icon name={icon} />
    {label}
  </button>
);

/** Appears once the close-up is here, so the rest of the panel never waits for it. */
const CloseUpChoice = ({
  layers,
  onLayers,
}: {
  layers: MapLayers;
  onLayers: (changes: Partial<MapLayers>) => void;
}) => {
  const closeUp = useCloseUp(true);

  if (closeUp === 'failed')
    return (
      <>
        <p className="muted" role="status">
          The drone close-up did not arrive. Check your signal.
        </p>
        <div className="row">
          <button type="button" onClick={askForCloseUp}>
            Try again
          </button>
        </div>
      </>
    );
  if (typeof closeUp === 'string') return null;

  return (
    <button
      type="button"
      role="switch"
      className={styles.switch}
      aria-checked={layers.closeUp !== false}
      aria-labelledby="drone-name"
      aria-describedby="drone-note"
      onClick={() => {
        onLayers({ closeUp: layers.closeUp === false });
      }}
    >
      <span>
        <span id="drone-name">Drone close-up</span>
        <small id="drone-note" className="muted">
          {`${new Date(`${closeUp.taken}T12:00`).toLocaleDateString('en-US', { dateStyle: 'medium' })}. The trucks have left.`}
        </small>
      </span>
      <span className={styles.track} />
    </button>
  );
};

export const LayerPanel = ({
  layers,
  hillScale,
  onLayers,
  onHills,
}: {
  layers: MapLayers;
  hillScale: HillScale;
  onLayers: (changes: Partial<MapLayers>) => void;
  onHills: (scale: HillScale) => void;
}) => {
  const threeD = Boolean(layers.threeD);

  return (
    <section className="panel" aria-label="Map layers">
      <div className="row">
        <Choice
          label="Flat"
          icon="map"
          checked={!threeD}
          onClick={() => {
            onLayers({ threeD: false });
          }}
        />
        <Choice
          label="3D"
          icon="cube"
          checked={threeD}
          onClick={() => {
            onLayers({ threeD: true });
          }}
        />
      </div>
      <div className="row">
        <Choice
          label="Terrain"
          icon="terrain"
          checked={layers.ground === 'terrain'}
          onClick={() => {
            onLayers({ ground: 'terrain' });
          }}
        />
        <Choice
          label="Photo"
          icon="photo"
          checked={layers.ground === 'photo'}
          onClick={() => {
            onLayers({ ground: 'photo' });
          }}
        />
      </div>
      {layers.ground === 'photo' ? (
        <>
          <div
            className={`row ${styles.years}`}
            role="group"
            aria-label="Photo year"
          >
            {photoYears.map(({ year }) => (
              <button
                key={year}
                type="button"
                aria-pressed={year === photoYearOf(layers)}
                onClick={() => {
                  onLayers({ photoYear: year });
                }}
              >
                {year}
              </button>
            ))}
          </div>
          <p className="muted">
            2023 is from November, with most leaves down. The rest are summer.
          </p>
          <CloseUpChoice layers={layers} onLayers={onLayers} />
        </>
      ) : null}
      <div className="row">
        {(['trails', 'contours', 'water'] as const).map((name) => (
          <Choice
            key={name}
            label={`${name.charAt(0).toUpperCase()}${name.slice(1)}`}
            icon={name}
            checked={layers[name]}
            onClick={() => {
              onLayers({ [name]: !layers[name] });
            }}
          />
        ))}
      </div>
      {threeD ? (
        <div className="row">
          <button
            type="button"
            onClick={() => {
              onHills(stepHillScale(hillScale, -1));
            }}
          >
            Flatter
          </button>
          <b>{`Hills ${String(hillScale)}×`}</b>
          <button
            type="button"
            onClick={() => {
              onHills(stepHillScale(hillScale, 1));
            }}
          >
            Taller
          </button>
        </div>
      ) : null}
      <p className="muted">
        Arrows show one-way trails. A ? means the direction is not confirmed.
      </p>
    </section>
  );
};
