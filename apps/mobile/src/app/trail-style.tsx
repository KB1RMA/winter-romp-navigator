import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { changeTrailStyle } from '@/actions/mapActions';
import { ActionRow, Form, PickerRow, Section } from '@/components/form';
import { TrailStylePreview } from '@/components/TrailStylePreview';
import { colors, showError } from '@/components/ui';
import { useAppState } from '@/hooks/useAppState';
import { useLayout } from '@/hooks/useLayout';
import {
  quickStyleOf,
  quickStyles,
  resolveTrailStyle,
  standardTrailStyle,
  type TrailStyle,
  trailStyleOptions,
} from '@/model/trailStyle';

const change = (changes: Partial<TrailStyle>) => {
  changeTrailStyle(changes).catch(showError);
};

/** How trails are drawn on every map, and what their colors mean. */
export default function TrailStyleScreen() {
  const { layers } = useAppState();
  const { landscape } = useLayout();
  const { left } = useSafeAreaInsets();
  const style = resolveTrailStyle(layers.trailStyle);
  const quick = quickStyleOf(style) ?? 'custom';

  const row = (setting: keyof TrailStyle, label: string) => (
    <PickerRow<string>
      label={label}
      value={style[setting]}
      options={trailStyleOptions[setting]}
      onChange={(value) => {
        // Only values from this setting's own options come back.
        change({ [setting]: value });
      }}
    />
  );

  return (
    <View style={[styles.screen, landscape && styles.sideways]}>
      {/* Beside or above the choices, so it stays in sight while they change. */}
      <ScrollView
        style={landscape ? styles.beside : styles.above}
        // The header is see-through on iOS, so the preview must start below it.
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          styles.preview,
          landscape && { paddingLeft: left + 12 },
        ]}
      >
        <TrailStylePreview style={style} />
      </ScrollView>
      <Form>
        <Section title="Quick style">
          <PickerRow<string>
            label="Style"
            value={quick}
            options={[
              ...quickStyles,
              ...(quick === 'custom'
                ? [{ value: 'custom', label: 'Custom' }]
                : []),
            ]}
            onChange={(value) => {
              const chosen = quickStyles.find(
                (option) => option.value === value,
              );
              if (chosen) change(chosen.style);
            }}
          />
        </Section>
        <Section
          title="Trails"
          footer="One-way arrows and ? marks show in every style. Faded trails are only on older maps."
        >
          {row('thickness', 'Thickness')}
          {row('colors', 'Colors')}
          {row('highlight', 'Current trail')}
        </Section>
        <Section title="Map">
          {row('background', 'Background')}
          {row('textSize', 'Names and arrows')}
        </Section>
        <Section>
          <ActionRow
            label="Reset to standard"
            onPress={() => changeTrailStyle(standardTrailStyle)}
          />
        </Section>
      </Form>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  sideways: { flexDirection: 'row' },
  beside: { flexGrow: 0, width: '45%' },
  above: { flexGrow: 0, maxHeight: '45%' },
  preview: { padding: 12 },
});
