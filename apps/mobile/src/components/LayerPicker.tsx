import { RADIUS, TOUCH_TARGET } from '@romp/shared';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { syncCloseUp } from '@/actions/closeUpActions';
import { changeLayers } from '@/actions/mapActions';
import { Icon, type IconName } from '@/components/Icon';
import { colors, pressedStyle, ripple, showError } from '@/components/ui';
import { useAccount } from '@/hooks/useAccount';
import { useAppState } from '@/hooks/useAppState';
import { useCloseUp } from '@/hooks/useCloseUp';
import {
  closeUpNote,
  type MapLayers,
  type PhotoYear,
  photoYearOf,
  photoYears,
  showsCloseUp,
  showsGroups,
} from '@/model/mapLayers';

const Choice = ({
  label,
  icon,
  selected,
  role,
  onPress,
}: {
  label: string;
  icon: IconName;
  selected: boolean;
  role: 'radio' | 'switch';
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole={role}
    accessibilityLabel={label}
    accessibilityState={{ checked: selected }}
    onPress={onPress}
    android_ripple={ripple}
    style={({ pressed }) => [
      styles.choice,
      selected && { backgroundColor: colors.forest },
      pressed && pressedStyle,
    ]}
  >
    <Icon
      name={icon}
      size={22}
      color={selected ? colors.onFill : colors.accent}
    />
    <Text style={[styles.label, selected && { color: colors.onFill }]}>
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
          android_ripple={ripple}
          style={({ pressed }) => [
            styles.pill,
            checked && { backgroundColor: colors.orange },
            pressed && pressedStyle,
          ]}
        >
          <Text
            maxFontSizeMultiplier={1.2}
            style={[styles.label, checked && { color: colors.onFill }]}
          >
            {year}
          </Text>
        </Pressable>
      );
    })}
  </View>
);

/** Shows once the close-up is on this device, or could not be downloaded. */
const CloseUpChoice = ({ on }: { on: boolean }) => {
  const { closeUp, syncing, problem } = useCloseUp();
  const { allowed } = useAccount();

  if (closeUp)
    return (
      <Pressable
        accessible
        accessibilityRole="switch"
        accessibilityLabel="Extra 3D details"
        accessibilityHint={closeUpNote(closeUp.taken)}
        accessibilityState={{ checked: on }}
        onPress={change({ closeUp: !on })}
        android_ripple={ripple}
        style={({ pressed }) => [styles.closeUp, pressed && pressedStyle]}
      >
        <View style={styles.words}>
          <Text style={styles.label}>Extra 3D details</Text>
          <Text style={styles.note}>{closeUpNote(closeUp.taken)}</Text>
        </View>
        {/* Only shows the state. The whole row is the button. */}
        <View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
        >
          <Switch value={on} trackColor={{ true: colors.forest }} />
        </View>
      </Pressable>
    );

  // Only someone who has been let in can try again.
  return problem && allowed ? (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: syncing }}
      disabled={syncing}
      onPress={syncCloseUp}
      android_ripple={ripple}
      style={({ pressed }) => [styles.closeUp, pressed && pressedStyle]}
    >
      <View style={styles.words}>
        <Text style={styles.label}>
          {syncing
            ? 'Getting the extra 3D details…'
            : 'Get the extra 3D details'}
        </Text>
        <Text style={styles.note}>{problem}</Text>
      </View>
    </Pressable>
  ) : null;
};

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
          icon="terrain"
          role="radio"
          selected={ground === 'terrain'}
          onPress={change({ ground: 'terrain' })}
        />
        <Choice
          label="Photo"
          icon="photo"
          role="radio"
          selected={ground === 'photo'}
          onPress={change({ ground: 'photo' })}
        />
      </View>
      {ground === 'photo' ? (
        <>
          <PhotoYears selected={photoYearOf(layers)} />
          <CloseUpChoice on={showsCloseUp(layers)} />
        </>
      ) : null}
      <View style={styles.row}>
        <Choice
          label="Trails"
          icon="trails"
          role="switch"
          selected={trails}
          onPress={change({ trails: !trails })}
        />
        <Choice
          label="Contours"
          icon="contours"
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
      {/* A row of its own: a fourth button beside those above would break its label. */}
      <View style={styles.row}>
        <Choice
          label="Other groups"
          icon="group"
          role="switch"
          selected={showsGroups(layers)}
          onPress={change({ groups: !showsGroups(layers) })}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          router.push('/map-settings');
        }}
        android_ripple={ripple}
        style={({ pressed }) => [styles.more, pressed && pressedStyle]}
      >
        <Icon name="settings" size={22} color={colors.accent} />
        <Text style={styles.label}>Map settings</Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  picker: {
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: RADIUS.card,
    padding: 10,
  },
  row: { flexDirection: 'row', gap: 8 },
  choice: {
    flex: 1,
    minHeight: 60,
    borderRadius: RADIUS.control,
    borderWidth: 1.5,
    borderColor: colors.line,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  more: {
    minHeight: 52,
    borderRadius: RADIUS.control,
    borderWidth: 1.5,
    borderColor: colors.line,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  closeUp: {
    minHeight: 60,
    borderRadius: RADIUS.control,
    borderWidth: 1.5,
    borderColor: colors.line,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  words: { flex: 1 },
  note: { fontSize: 13, color: colors.muted },
  label: { fontSize: 15, fontWeight: '700', color: colors.text },
  years: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  pill: {
    flexGrow: 1,
    minWidth: 48,
    minHeight: TOUCH_TARGET,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: colors.orange,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
