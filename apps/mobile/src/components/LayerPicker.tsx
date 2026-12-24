import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { changeLayers } from '@/actions/mapActions';
import { colors, showError } from '@/components/ui';
import { useAppState } from '@/hooks/useAppState';
import {
  type MapLayers,
  type PhotoYear,
  photoYearOf,
  photoYears,
} from '@/model/mapLayers';
import {
  DEFAULT_HILL_SCALE,
  type HillScale,
  stepHillScale,
} from '@/model/reliefScene';

const Choice = ({
  label,
  icon,
  selected,
  role,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  selected: boolean;
  role: 'radio' | 'switch';
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole={role}
    accessibilityLabel={label}
    accessibilityState={{ checked: selected }}
    onPress={onPress}
    style={[styles.choice, selected && { backgroundColor: colors.forest }]}
  >
    <Ionicons
      name={icon}
      size={22}
      color={selected ? colors.card : colors.forest}
    />
    <Text style={[styles.label, selected && { color: colors.card }]}>
      {label}
    </Text>
  </Pressable>
);

const change = (changes: Partial<MapLayers>) => () => {
  changeLayers(changes).catch(showError);
};

/** One step flatter or taller. Faded at the end of the range. */
const HillStep = ({
  scale,
  step,
  onChange,
}: {
  scale: HillScale;
  step: 1 | -1;
  onChange: (scale: HillScale) => void;
}) => {
  const next = stepHillScale(scale, step);
  const atEnd = next === scale;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={step < 0 ? 'Flatter hills' : 'Taller hills'}
      accessibilityState={{ disabled: atEnd }}
      disabled={atEnd}
      onPress={() => {
        onChange(next);
      }}
      style={[styles.choice, atEnd && { opacity: 0.4 }]}
    >
      <Ionicons
        name={step < 0 ? 'remove' : 'add'}
        size={22}
        color={colors.forest}
      />
      <Text style={styles.label}>{step < 0 ? 'Less' : 'More'}</Text>
    </Pressable>
  );
};

/** Belongs to the Photo button above it, so it must not look like more map layers. */
const PhotoYears = ({ selected }: { selected: PhotoYear }) => (
  <View style={styles.years}>
    <Text style={styles.label}>Photo year</Text>
    <View accessibilityRole="radiogroup" style={styles.pills}>
      {photoYears.map(({ year, feet }) => {
        const checked = year === selected;
        const color = checked ? colors.card : colors.text;

        return (
          <Pressable
            key={year}
            accessibilityRole="radio"
            accessibilityLabel={`${year} photo, ${String(feet)} feet per dot`}
            accessibilityState={{ checked }}
            onPress={() => {
              changeLayers({ photoYear: year }).catch(showError);
            }}
            style={[styles.pill, checked && { backgroundColor: colors.orange }]}
          >
            <Text maxFontSizeMultiplier={1.2} style={[styles.label, { color }]}>
              {year}
            </Text>
            <Text maxFontSizeMultiplier={1.2} style={{ fontSize: 13, color }}>
              {`${String(feet)} ft`}
            </Text>
          </Pressable>
        );
      })}
    </View>
    <Text style={styles.note}>
      Feet of ground per dot: smaller is sharper. 2023 is from November, with
      most leaves down. The rest are summer.
    </Text>
  </View>
);

type Props = {
  /** Offers to switch between the flat map and the 3D view, where a screen has both. */
  view?: {
    threeD: boolean;
    onSwitch: () => void;
    /** What only the 3D view can change, offered while it shows. */
    relief?: {
      measuring: boolean;
      onMeasure: () => void;
    };
  };
};

/** Switches what the map shows. Buttons, not small switches: people wear gloves. */
export const LayerPicker = ({ view }: Props) => {
  const { layers } = useAppState();
  const { ground, trails, contours, water } = layers;
  const hills = layers.hillScale ?? DEFAULT_HILL_SCALE;

  const onHills = (hillScale: HillScale) => {
    changeLayers({ hillScale }).catch(showError);
  };

  return (
    <View style={styles.picker}>
      {view ? (
        <View style={styles.row}>
          <Choice
            label="Flat"
            icon="map"
            role="radio"
            selected={!view.threeD}
            onPress={() => {
              if (view.threeD) view.onSwitch();
            }}
          />
          <Choice
            label="3D"
            icon="cube"
            role="radio"
            selected={view.threeD}
            onPress={() => {
              if (!view.threeD) view.onSwitch();
            }}
          />
        </View>
      ) : null}
      {view?.threeD && view.relief ? (
        <>
          <View style={[styles.row, { alignItems: 'center' }]}>
            <HillStep scale={hills} step={-1} onChange={onHills} />
            <Text style={[styles.label, styles.hills]}>
              {`Hills ${String(hills)}×`}
            </Text>
            <HillStep scale={hills} step={1} onChange={onHills} />
          </View>
          <View style={styles.row}>
            <Choice
              label="Speed stats"
              icon="speedometer"
              role="switch"
              selected={view.relief.measuring}
              onPress={view.relief.onMeasure}
            />
          </View>
        </>
      ) : null}
      <View style={styles.row}>
        <Choice
          label="Terrain"
          icon="triangle"
          role="radio"
          selected={ground === 'terrain'}
          onPress={change({ ground: 'terrain' })}
        />
        <Choice
          label="Photo"
          icon="image"
          role="radio"
          selected={ground === 'photo'}
          onPress={change({ ground: 'photo' })}
        />
      </View>
      {ground === 'photo' ? (
        <PhotoYears selected={photoYearOf(layers)} />
      ) : null}
      <View style={styles.row}>
        <Choice
          label="Trails"
          icon="git-branch"
          role="switch"
          selected={trails}
          onPress={change({ trails: !trails })}
        />
        <Choice
          label="Contours"
          icon="reorder-four"
          role="switch"
          selected={contours}
          onPress={change({ contours: !contours })}
        />
        <Choice
          label="Water"
          icon="water"
          role="switch"
          selected={water}
          onPress={change({ water: !water })}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          router.push('/trail-style');
        }}
        style={styles.more}
      >
        <Ionicons name="color-palette" size={22} color={colors.forest} />
        <Text style={styles.label}>Trail style</Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  picker: {
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 10,
  },
  row: { flexDirection: 'row', gap: 8 },
  choice: {
    flex: 1,
    minHeight: 60,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  more: {
    minHeight: 52,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: { fontSize: 15, fontWeight: '700', color: colors.text },
  hills: { flex: 1, textAlign: 'center' },
  years: {
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FFF4E6',
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: {
    flexGrow: 1,
    minWidth: 48,
    minHeight: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: colors.orange,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: { fontSize: 13, color: colors.text },
});
