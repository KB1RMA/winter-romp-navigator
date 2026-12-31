import {
  closeUpNote,
  type MapLayers,
  photoYearOf,
  photoYears,
  showsGroups,
} from '@/model/mapLayers';
import { type HillScale, stepHillScale } from '@/model/reliefScene';
import { askForCloseUp, useCloseUp } from '../closeUp';
import { Icon, type IconName } from './Icon';
import styles from './LayerPanel.module.css';
import { Button, Muted, PanelFrame, Row } from './ui';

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
  <Button className={styles.choice} aria-pressed={checked} onClick={onClick}>
    <Icon name={icon} />
    {label}
  </Button>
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
        <Muted role="status">
          The extra 3D details did not arrive. Check your signal.
        </Muted>
        <Row>
          <Button onClick={askForCloseUp}>Try again</Button>
        </Row>
      </>
    );
  if (typeof closeUp === 'string') return null;

  return (
    <Button
      role="switch"
      className={styles.switch}
      aria-checked={layers.closeUp !== false}
      aria-labelledby="close-up-name"
      aria-describedby="close-up-note"
      onClick={() => {
        onLayers({ closeUp: layers.closeUp === false });
      }}
    >
      <span>
        <span id="close-up-name">Extra 3D details</span>
        <Muted as="small" id="close-up-note">
          {closeUpNote(closeUp.taken)}
        </Muted>
      </span>
      <span className={styles.track} />
    </Button>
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
    <PanelFrame aria-label="Map layers">
      <Row>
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
      </Row>
      <Row>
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
      </Row>
      {layers.ground === 'photo' ? (
        <>
          <Row className={styles.years} role="group" aria-label="Photo year">
            {photoYears.map(({ year }) => (
              <Button
                key={year}
                aria-pressed={year === photoYearOf(layers)}
                onClick={() => {
                  onLayers({ photoYear: year });
                }}
              >
                {year}
              </Button>
            ))}
          </Row>
          <Muted>
            2023 is from November, with most leaves down. The rest are summer.
          </Muted>
          <CloseUpChoice layers={layers} onLayers={onLayers} />
        </>
      ) : null}
      <Row>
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
      </Row>
      <Row>
        <Choice
          label="Other groups"
          icon="group"
          checked={showsGroups(layers)}
          onClick={() => {
            onLayers({ groups: !showsGroups(layers) });
          }}
        />
      </Row>
      {threeD ? (
        <Row>
          <Button
            onClick={() => {
              onHills(stepHillScale(hillScale, -1));
            }}
          >
            Flatter
          </Button>
          <b>{`Hills ${String(hillScale)}×`}</b>
          <Button
            onClick={() => {
              onHills(stepHillScale(hillScale, 1));
            }}
          >
            Taller
          </Button>
        </Row>
      ) : null}
      <Muted>
        Arrows show one-way trails. A ? means the direction is not confirmed.
      </Muted>
    </PanelFrame>
  );
};
