import { PALETTE, RADIUS, TOUCH_TARGET } from '@romp/shared';
import { useMapData } from '@/hooks/useMapData';
import { StyleSheet, Text, View } from 'react-native';
import { ElevationChart } from '@/components/ElevationChart';
import { Icon } from '@/components/Icon';
import { colors } from '@/components/ui';
import { useDriveLayout } from '@/hooks/useDriveLayout';
import {
  describeAfter,
  describeNext,
  describePlace,
  describeTrail,
  describeTurn,
  formatAhead,
  labelPlace,
  type Line,
  sideLabels,
  type Tone,
} from '@/model/driveText';
import { climbOf } from '@/model/hills';
import { type Ahead, STRIP_M, type Turn } from '@/model/lookAhead';
import type { Whereabouts } from '@/model/trailMatch';

const tones: Record<Tone, string> = {
  normal: colors.text,
  good: colors.good,
  caution: colors.caution,
  danger: colors.dangerText,
};

/** Degrees to turn an arrow that points up. */
const turns: Record<Turn['side'], number> = {
  ahead: 0,
  'slight-left': -40,
  left: -90,
  'sharp-left': -135,
  'slight-right': 40,
  right: 90,
  'sharp-right': 135,
};

const useSizes = () => {
  const { large, landscape } = useDriveLayout();
  if (large)
    return { label: 22, title: 44, distance: 52, name: 32, line: 25, icon: 50 };

  return landscape
    ? { label: 14, title: 25, distance: 26, name: 20, line: 16, icon: 28 }
    : { label: 15, title: 28, distance: 30, name: 22, line: 17, icon: 32 };
};

const Note = ({
  line,
  size,
  onRed = false,
}: {
  line: Line;
  size: number;
  onRed?: boolean;
}) => (
  <Text
    maxFontSizeMultiplier={1.2}
    style={{
      fontSize: size,
      fontWeight: '700',
      color: onRed ? colors.onFill : tones[line.tone],
      fontVariant: ['tabular-nums'],
    }}
  >
    {line.text}
  </Text>
);

const roughFeet = (feet: number) => `${String(Math.round(feet / 10) * 10)} ft`;

/** The ground for the next quarter mile. Only on a tablet: a phone needs the room for the map. */
const GroundAhead = ({ ahead }: { ahead: Ahead }) => {
  const sizes = useSizes();
  const { heights, junctions } = ahead;
  if (ahead.way === null || heights?.length === 0) return null;
  const { up, down } = climbOf(heights ?? []);
  const sum = `Up about ${roughFeet(up)}, down ${roughFeet(down)}`;
  const text = { fontSize: sizes.line * 0.75, color: colors.muted };

  return (
    <View style={styles.ground}>
      {heights ? (
        <ElevationChart
          truck
          heights={heights}
          height={76}
          range={STRIP_M}
          junction={junctions[0]?.distance ?? null}
          label={`Next quarter mile on this trail. ${sum}`}
        />
      ) : null}
      <Text maxFontSizeMultiplier={1.2} style={[styles.groundText, text]}>
        {heights
          ? `Next 1/4 mile if you stay on this trail. ${sum}`
          : 'Hills ahead not known: no height data'}
      </Text>
    </View>
  );
};

/** The trail the truck is on and what to know about it. Turns red when driving a one-way trail the wrong way. */
export const NowCard = ({
  where,
  ahead,
  problem,
  away,
}: {
  where: Whereabouts;
  ahead: Ahead | null;
  problem: string | null;
  /** Too far from every trail for "off trail" to mean much. */
  away: boolean;
}) => {
  const sizes = useSizes();
  const { large, landscape } = useDriveLayout();
  const { network } = useMapData();
  const place = describePlace(network, where);
  const lines = ahead ? describeTrail(ahead) : [];
  const wrongWay = ahead?.direction === 'against';
  const known = where.status === 'on';

  return (
    <View
      accessibilityLiveRegion={wrongWay ? 'assertive' : 'polite'}
      style={[
        styles.card,
        // Room for two lines, so the buttons above rarely move.
        {
          minHeight:
            32 + sizes.label * 1.2 + sizes.title * 1.2 + sizes.line * 2.6,
        },
        !known && { backgroundColor: colors.unknown },
        wrongWay && { backgroundColor: colors.danger },
        // Upright, a tablet has room beside the words.
        !landscape && { flexDirection: 'row', alignItems: 'center', gap: 20 },
      ]}
    >
      <View style={[styles.words, !landscape && { flex: 1 }]}>
        <View style={styles.label}>
          <Icon
            name="navigate"
            size={sizes.label}
            color={wrongWay ? colors.onFill : colors.orange}
          />
          <Text
            maxFontSizeMultiplier={1.2}
            style={{
              fontSize: sizes.label,
              fontWeight: '700',
              color: wrongWay ? colors.onFill : colors.muted,
            }}
          >
            {problem || away ? 'Your position' : labelPlace(where)}
          </Text>
        </View>
        <Text
          numberOfLines={2}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.2}
          style={{
            fontSize: sizes.title,
            fontWeight: '800',
            color: wrongWay ? colors.onFill : colors.text,
          }}
        >
          {problem
            ? 'No location'
            : away && where.status === 'off'
              ? 'Not at the event'
              : place.title}
        </Text>
        {(problem ?? place.detail) ? (
          <Text
            numberOfLines={3}
            maxFontSizeMultiplier={1.2}
            style={{
              fontSize: sizes.line,
              fontWeight: '600',
              color: wrongWay ? colors.onFill : colors.detail,
            }}
          >
            {problem ?? place.detail}
          </Text>
        ) : null}
        {lines.map((line) => (
          <Note
            key={line.text}
            line={line}
            size={sizes.line}
            onRed={wrongWay}
          />
        ))}
      </View>
      {large && ahead && !wrongWay ? (
        <View style={landscape ? null : { flex: 1 }}>
          <GroundAhead ahead={ahead} />
        </View>
      ) : null}
    </View>
  );
};

const TurnRow = ({ turn }: { turn: Turn }) => {
  const sizes = useSizes();
  const { name, warning } = describeTurn(turn);
  const blocked = warning?.tone === 'danger';
  const how = [
    sideLabels[turn.side],
    ...(turn.stays ? ['stay on this trail'] : []),
  ].join(', ');

  return (
    <View
      accessible
      accessibilityLabel={[how, name, warning?.text].filter(Boolean).join(', ')}
      style={[styles.turn, turn.stays && styles.stays]}
    >
      <View
        style={
          blocked
            ? null
            : { transform: [{ rotate: `${String(turns[turn.side])}deg` }] }
        }
      >
        <Icon
          name={blocked ? 'noEntry' : 'arrowUp'}
          size={sizes.icon}
          color={blocked ? colors.dangerText : colors.text}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          numberOfLines={3}
          maxFontSizeMultiplier={1.2}
          style={{
            fontSize: sizes.name,
            fontWeight: turn.stays ? '800' : '700',
            color: colors.text,
          }}
        >
          {name}
        </Text>
        <View style={styles.about}>
          <Note line={{ text: how, tone: 'normal' }} size={sizes.line * 0.9} />
          {warning ? <Note line={warning} size={sizes.line * 0.9} /> : null}
        </View>
      </View>
    </View>
  );
};

/** The next junction: how far, and every way out of it. Null when the trail is not known. */
export const NextCard = ({ ahead }: { ahead: Ahead | null }) => {
  const sizes = useSizes();
  const { large } = useDriveLayout();
  if (!ahead) return null;
  const [next] = ahead.junctions;
  const after = large ? describeAfter(ahead.junctions) : null;

  return (
    <View style={styles.next}>
      <View style={styles.sign}>
        <Text
          maxFontSizeMultiplier={1.2}
          style={[styles.signText, { fontSize: sizes.name }]}
        >
          {next ? 'Next junction in' : describeNext(ahead, next)}
        </Text>
        {next ? (
          <Text
            maxFontSizeMultiplier={1.2}
            style={[
              styles.signText,
              { fontSize: sizes.distance, fontVariant: ['tabular-nums'] },
            ]}
          >
            {formatAhead(next.distance)}
          </Text>
        ) : null}
      </View>
      {next ? (
        <View style={styles.turns}>
          {next.turns.map((turn) => (
            <TurnRow
              key={`${turn.trails.map(({ id }) => id).join()}${String(turn.angle)}`}
              turn={turn}
            />
          ))}
        </View>
      ) : null}
      {after ? (
        <Text
          numberOfLines={2}
          maxFontSizeMultiplier={1.2}
          style={[styles.after, { fontSize: sizes.line * 0.85 }]}
        >
          {after}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 4,
  },
  words: { gap: 4 },
  ground: { gap: 4, marginTop: 4 },
  groundText: { fontWeight: '600' },
  label: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  next: {
    backgroundColor: colors.card,
    borderRadius: 16,
    overflow: 'hidden',
  },
  // Blue like a road sign, so what is coming never looks like where the truck is.
  sign: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: PALETTE.junctionFill.light,
  },
  signText: { fontWeight: '800', color: colors.onFill },
  turns: { padding: 6, gap: 2 },
  turn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: TOUCH_TARGET,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.control,
  },
  stays: { backgroundColor: colors.stays },
  about: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 },
  after: {
    fontWeight: '600',
    color: colors.muted,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
});
