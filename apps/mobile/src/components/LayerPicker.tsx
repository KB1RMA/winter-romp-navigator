import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { changeLayers } from '@/actions/mapActions';
import { colors, showError } from '@/components/ui';
import { useAppState } from '@/hooks/useAppState';
import type { MapLayers } from '@/model/mapLayers';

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

/** Switches what the map shows. Buttons, not small switches: people wear gloves. */
export const LayerPicker = () => {
  const { layers } = useAppState();
  const { ground, trails, contours, water } = layers;

  return (
    <View style={styles.picker}>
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
  );
};

const styles = StyleSheet.create({
  picker: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 10,
  },
  choice: {
    flexGrow: 1,
    flexBasis: '30%',
    minHeight: 60,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  label: { fontSize: 15, fontWeight: '700', color: colors.text },
});
