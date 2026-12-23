import { type MapLayers, photoYearOf, photoYears } from '@/model/mapLayers';
import { type HillScale, stepHillScale } from '@/model/reliefScene';

const Choice = ({
  label,
  checked,
  onClick,
}: {
  label: string;
  checked: boolean;
  onClick: () => void;
}) => (
  <button type="button" aria-pressed={checked} onClick={onClick}>
    {label}
  </button>
);

export const LayerPanel = ({
  layers,
  threeD,
  hillScale,
  onLayers,
  onHills,
}: {
  layers: MapLayers;
  threeD: boolean;
  hillScale: HillScale;
  onLayers: (changes: Partial<MapLayers>) => void;
  onHills: (scale: HillScale) => void;
}) => (
  <section className="panel" aria-label="Map layers">
    <div className="row">
      <Choice
        label="Terrain"
        checked={layers.ground === 'terrain'}
        onClick={() => {
          onLayers({ ground: 'terrain' });
        }}
      />
      <Choice
        label="Photo"
        checked={layers.ground === 'photo'}
        onClick={() => {
          onLayers({ ground: 'photo' });
        }}
      />
    </div>
    {layers.ground === 'photo' ? (
      <>
        <div className="row">
          {photoYears.map(({ year }) => (
            <Choice
              key={year}
              label={year}
              checked={year === photoYearOf(layers)}
              onClick={() => {
                onLayers({ photoYear: year });
              }}
            />
          ))}
        </div>
        <p className="muted">
          2023 is from November, with most leaves down. The rest are summer.
        </p>
      </>
    ) : null}
    <div className="row">
      {(['trails', 'contours', 'water'] as const).map((name) => (
        <Choice
          key={name}
          label={`${name.charAt(0).toUpperCase()}${name.slice(1)}`}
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
