import Ionicons from '@expo/vector-icons/Ionicons';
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
  changes,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  selected: boolean;
  role: 'radio' | 'switch';
  changes: Partial<MapLayers>;
}) => (
  <Pressable
    accessibilityRole={role}
    accessibilityLabel={label}
    accessibilityState={{ checked: selected }}
    onPress={() => {
      changeLayers(changes).catch(showError);
    }}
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

/** Switches what the map shows. Buttons, not small switches: people wear gloves. */
export const LayerPicker = () => {
  const { layers } = useAppState();
  const { ground, trails, contours, water } = layers;

  return (
    <View style={styles.picker}>
      <View style={styles.row}>
        <Choice
          label="Terrain"
          icon="triangle"
          role="radio"
          selected={ground === 'terrain'}
          changes={{ ground: 'terrain' }}
        />
        <Choice
          label="Photo"
          icon="image"
          role="radio"
          selected={ground === 'photo'}
          changes={{ ground: 'photo' }}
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
          changes={{ trails: !trails }}
        />
        <Choice
          label="Contours"
          icon="reorder-four"
          role="switch"
          selected={contours}
          changes={{ contours: !contours }}
        />
        <Choice
          label="Water"
          icon="water"
          role="switch"
          selected={water}
          changes={{ water: !water }}
        />
      </View>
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
  label: { fontSize: 15, fontWeight: '700', color: colors.text },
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
