import { RADIUS } from '@romp/shared';
import { useMapData } from '@/hooks/useMapData';
import type { Condition } from '@romp/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { aboutActions } from '@/actions/aboutActions';
import { newSpot, reportActions } from '@/actions/reportActions';
import { conditionStyles } from '@/components/conditionStyles';
import { TERMS_SUMMARY } from '@/components/terms';
import { Icon } from '@/components/Icon';
import {
  Button,
  colors,
  pressedStyle,
  ripple,
  showError,
} from '@/components/ui';
import { useAppState } from '@/hooks/useAppState';
import { useLayout } from '@/hooks/useLayout';
import { useReports } from '@/hooks/useReports';
import { formatAhead } from '@/model/driveText';
import type { LngLat } from '@/model/geo';
import {
  type Obstacle,
  obstacleName,
  suggestObstacles,
} from '@/model/obstacles';
import { conditions } from '@/model/reports';

export type Reported = {
  id: string;
  condition: Condition;
  obstacle: Obstacle;
};

type Props = {
  /** Where the person was at the first tap, or the obstacle they are looking at. */
  about: { point: LngLat } | { obstacle: Obstacle };
  /** When that was. */
  at: number;
  onReported: (reported: Reported) => void;
};

/** Before the first report, because it shows that someone was at a place at a time. */
const Notice = () => (
  <>
    <Text style={styles.title}>Who sees a report</Text>
    <Text style={styles.text}>
      Everyone at the event sees it with its place and time, but not your name.
      So it shows that someone was here now. Reports are deleted two weeks
      later.
    </Text>
    <Text style={styles.text}>{TERMS_SUMMARY}</Text>
    <Button
      label="I agree"
      onPress={async () => {
        await aboutActions.acceptTerms();
        await reportActions.noticeSeen();
      }}
    />
  </>
);

/** One tap says what an obstacle is like. Nothing here needs typing: people use it in a moving truck. */
export const ReportPicker = ({ about, at, onReported }: Props) => {
  const { tablet } = useLayout();
  const { obstacles, noticeSeen } = useReports();
  const { network } = useMapData();
  const { termsAcceptedAt } = useAppState();
  // Settled once, so that buttons never move under a finger.
  const [{ choices, suggested }] = useState(() => {
    if ('obstacle' in about) return { choices: [], suggested: about.obstacle };
    const { near, likely, canAdd } = suggestObstacles(obstacles, about.point);
    const added = newSpot(about.point);

    return {
      choices: [
        ...near.map(({ obstacle, distance }) => ({
          obstacle,
          label: `${obstacleName(network, obstacle)} · ${formatAhead(distance)} away`,
        })),
        ...(canAdd
          ? [{ obstacle: added, label: 'A new spot, right here' }]
          : []),
      ],
      suggested: likely ?? added,
    };
  });
  const [chosen, setChosen] = useState(suggested);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);

  // Someone may have read the notice before it asked them to agree.
  if (!noticeSeen || termsAcceptedAt === null) return <Notice />;

  if (choosing)
    return (
      <>
        <Text style={styles.title}>Which place?</Text>
        {choices.map(({ obstacle, label }) => (
          <Button
            key={obstacle.id}
            label={label}
            kind={obstacle.id === chosen.id ? 'primary' : 'secondary'}
            onPress={() => {
              setChosen(obstacle);
              setChoosing(false);
            }}
          />
        ))}
      </>
    );

  const report = async (condition: Condition) => {
    setBusy(true);

    try {
      const id = await reportActions.report(chosen, condition, at);
      onReported({ id, condition, obstacle: chosen });
    } catch (error) {
      showError(error);
      setBusy(false);
    }
  };

  return (
    <>
      <Text style={[styles.title, tablet && { fontSize: 26 }]}>
        {`${obstacleName(network, chosen)}: what is it like?`}
      </Text>
      <View style={styles.choices}>
        {conditions.map(({ value, label }) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityLabel={`Report: ${label}`}
            disabled={busy}
            onPress={() => {
              void report(value);
            }}
            android_ripple={ripple}
            style={({ pressed }) => [
              styles.choice,
              {
                minHeight: tablet ? 96 : 84,
                backgroundColor: conditionStyles[value].color,
              },
              pressed && pressedStyle,
              busy && { opacity: 0.6 },
            ]}
          >
            <Icon
              name={conditionStyles[value].icon}
              size={tablet ? 30 : 22}
              color={colors.onFill}
            />
            <Text
              maxFontSizeMultiplier={1.2}
              style={[styles.choiceLabel, tablet && { fontSize: 22 }]}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      {choices.length > 1 ? (
        <Button
          label="It's somewhere else"
          kind="secondary"
          onPress={() => {
            setChoosing(true);
          }}
        />
      ) : null}
    </>
  );
};

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  text: { fontSize: 16, lineHeight: 22, color: colors.text },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  choice: {
    flexGrow: 1,
    flexBasis: '30%',
    borderRadius: RADIUS.button,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 8,
    gap: 2,
  },
  choiceLabel: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.onFill,
    textAlign: 'center',
  },
});
