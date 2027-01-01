import { RNHostView } from '@expo/ui';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  changeDemoMode,
  changeLayers,
  changeSpeedStats,
  changeTrailStyle,
} from '@/actions/mapActions';
import { changeGpsStats } from '@/actions/locationActions';
import { changeWrongWayAlert } from '@/actions/warningActions';
import { AboutSection } from '@/components/AboutSection';
import { MapDownload } from '@/components/MapDownload';
import {
  ActionRow,
  Form,
  PickerRow,
  Section,
  SwitchRow,
} from '@/components/form';
import { TrailStylePreview } from '@/components/TrailStylePreview';
import { colors, showError } from '@/components/ui';
import { useAppState } from '@/hooks/useAppState';
import { useLayout } from '@/hooks/useLayout';
import { photoYears } from '@/model/mapLayers';
import { DEFAULT_HILL_SCALE, HILL_SCALES } from '@/model/reliefScene';
import {
  quickStyleOf,
  quickStyles,
  resolveTrailStyle,
  standardTrailStyle,
  type TrailStyle,
  trailStyleOptions,
} from '@/model/trailStyle';
import { wrongWayAlertOptions } from '@/model/wrongWay';

const change = (changes: Partial<TrailStyle>) => {
  changeTrailStyle(changes).catch(showError);
};

/** No iPad has a vibration motor. */
const cannotVibrate = Platform.OS === 'ios' && Platform.isPad;

const hillOptions = HILL_SCALES.map((value) => ({
  value,
  label: `${String(value)}×`,
}));

const photoNote = `Photo years, in feet of ground per dot (smaller is sharper): ${photoYears
  .map(({ year, feet }) => `${year} ${String(feet)} ft`)
  .join(
    ', ',
  )}. 2023 is from November, with most leaves down. The rest are summer.`;

/** Everything about the maps that is set once. What changes while looking at a map is in the layer picker. */
export default function MapSettingsScreen() {
  const { layers, wrongWayAlert, speedStats, gpsStats, demoMode } =
    useAppState();
  const { tablet, landscape } = useLayout();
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
    <View style={[styles.screen, tablet && landscape && styles.sideways]}>
      {/* A tablet has room to keep it in sight, beside or above the choices. */}
      {tablet ? (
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
      ) : null}
      <Form>
        {/* On a phone it would crowd out the settings, so it scrolls away with them. */}
        {tablet ? null : (
          <Section>
            <RNHostView matchContents={{ vertical: true }}>
              <View>
                <TrailStylePreview style={style} />
              </View>
            </RNHostView>
          </Section>
        )}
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
        <Section>
          <ActionRow
            label="Reset trail style"
            onPress={() => changeTrailStyle(standardTrailStyle)}
          />
        </Section>
        <Section
          title="Map"
          footer={`Markings are trail names, arrows and ? marks. The preview does not show this. Hill height only changes the 3D view. ${photoNote}`}
        >
          {row('background', 'Background')}
          {row('textSize', 'Name and arrow size')}
          {row('markings', 'Markings appear')}
          <PickerRow<number>
            label="3D hill height"
            value={layers.hillScale ?? DEFAULT_HILL_SCALE}
            options={hillOptions}
            onChange={(value) => {
              const hillScale = HILL_SCALES.find((scale) => scale === value);
              if (hillScale) changeLayers({ hillScale }).catch(showError);
            }}
          />
        </Section>
        <Section
          title="Driving"
          {...(cannotVibrate
            ? {
                footer:
                  'An iPad cannot vibrate, so with vibrate only, just the red card warns.',
              }
            : {})}
        >
          <PickerRow<string>
            label="Wrong-way warning"
            value={wrongWayAlert}
            options={wrongWayAlertOptions}
            onChange={(value) => {
              const chosen = wrongWayAlertOptions.find(
                (option) => option.value === value,
              );
              if (chosen) changeWrongWayAlert(chosen.value).catch(showError);
            }}
          />
        </Section>
        <MapDownload />
        <AboutSection />
        <Section
          title="Developer"
          footer="Demo mode adds practice drives with a made-up truck and, for organizers on a test server, simulated groups. For trying the app away from the event. GPS stats show on the map and driving view: how exact and how frequent positions are and, on an iPhone or iPad, the battery. iPhones and iPads do not tell apps how many satellites they use."
        >
          <SwitchRow
            label="Demo mode"
            value={demoMode}
            onChange={changeDemoMode}
          />
          <SwitchRow
            label="3D speed stats"
            value={speedStats}
            onChange={changeSpeedStats}
          />
          <SwitchRow
            label="GPS stats"
            value={gpsStats}
            onChange={changeGpsStats}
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
