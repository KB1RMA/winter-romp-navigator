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

/** Belongs to the Photo button above it, so it must not look like more map layers. */
const PhotoYears = ({ selected }: { selected: PhotoYear }) => (
  <View
    accessibilityRole="radiogroup"
    accessibilityLabel="Photo year"
    style={styles.years}
  >
    {photoYears.map(({ year, feet }) => {
      const checked = year === selected;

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
          <Text
            maxFontSizeMultiplier={1.2}
            style={[styles.label, checked && { color: colors.card }]}
          >
            {year}
          </Text>
        </Pressable>
      );
    })}
  </View>
);

type Props = {
  /** Offers to switch between the flat map and the 3D view, where a screen has both. */
  view?: {
    threeD: boolean;
    onSwitch: () => void;
  };
};

/** Switches what the map shows while looking at it. Buttons, not small switches: people wear gloves. */
export const LayerPicker = ({ view }: Props) => {
  const { layers } = useAppState();
  const { ground, trails, contours, water } = layers;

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
          router.push('/map-settings');
        }}
        style={styles.more}
      >
        <Ionicons name="settings" size={22} color={colors.forest} />
        <Text style={styles.label}>Map settings</Text>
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
  years: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  pill: {
    flexGrow: 1,
    minWidth: 48,
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
