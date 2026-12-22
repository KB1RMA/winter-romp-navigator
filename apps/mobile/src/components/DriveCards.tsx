import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/components/ui';
import { useLayout } from '@/hooks/useLayout';
import {
  describeNext,
  describePlace,
  describeTrail,
  describeTurn,
  formatAhead,
  type Line,
  sideLabels,
  type Tone,
} from '@/model/driveText';
import type { Ahead, Turn } from '@/model/lookAhead';
import type { Whereabouts } from '@/model/trailMatch';
import { trailNetwork } from '@/model/trailNetwork';

const tones: Record<Tone, string> = {
  normal: colors.text,
  good: '#1B6E30',
  caution: '#A33B00',
  danger: colors.danger,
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

/** Big enough to read from the driver's seat. A tablet sits further away than a phone in the hand. */
const useSizes = () => {
  const { tablet, landscape } = useLayout();
  if (tablet) return { title: 42, distance: 60, name: 30, line: 24, icon: 44 };

  return landscape
    ? { title: 25, distance: 34, name: 20, line: 17, icon: 28 }
    : { title: 30, distance: 42, name: 23, line: 19, icon: 34 };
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
      color: onRed ? colors.card : tones[line.tone],
    }}
  >
    {line.text}
  </Text>
);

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
  const place = describePlace(trailNetwork, where);
  const lines = ahead ? describeTrail(ahead) : [];
  const wrongWay = ahead?.direction === 'against';
  const known = where.status === 'on';

  return (
    <View
      accessibilityLiveRegion={wrongWay ? 'assertive' : 'polite'}
      style={[
        styles.card,
        // Room for two lines, so the buttons above rarely move.
        { minHeight: 32 + sizes.title * 1.2 + sizes.line * 2.6 },
        !known && { backgroundColor: '#FFF3BF' },
        wrongWay && { backgroundColor: colors.danger },
      ]}
    >
      <Text
        numberOfLines={2}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.2}
        style={{
          fontSize: sizes.title,
          fontWeight: '800',
          color: wrongWay ? colors.card : colors.text,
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
            color: wrongWay ? colors.card : '#3B3F37',
          }}
        >
          {problem ?? place.detail}
        </Text>
      ) : null}
      {lines.map((line) => (
        <Note key={line.text} line={line} size={sizes.line} onRed={wrongWay} />
      ))}
    </View>
  );
};

const TurnRow = ({ turn }: { turn: Turn }) => {
  const sizes = useSizes();
  const { name, warning } = describeTurn(turn);
  const blocked = warning?.tone === 'danger';

  return (
    <View
      accessible
      accessibilityLabel={[sideLabels[turn.side], name, warning?.text]
        .filter(Boolean)
        .join(', ')}
      style={styles.turn}
    >
      <View
        style={
          blocked
            ? null
            : { transform: [{ rotate: `${String(turns[turn.side])}deg` }] }
        }
      >
        <Ionicons
          name={blocked ? 'remove-circle' : 'arrow-up'}
          size={sizes.icon}
          color={blocked ? colors.danger : colors.text}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          numberOfLines={3}
          maxFontSizeMultiplier={1.2}
          style={{
            fontSize: sizes.name,
            fontWeight: turn.stays ? '800' : '600',
            color: colors.text,
          }}
        >
          {name}
        </Text>
        {warning ? <Note line={warning} size={sizes.line * 0.85} /> : null}
      </View>
      {blocked ? (
        <Text style={{ fontSize: sizes.line, color: colors.text }}>
          {sideLabels[turn.side]}
        </Text>
      ) : null}
    </View>
  );
};

/** The next junction: how far, and every way out of it. Null when the trail is not known. */
export const NextCard = ({ ahead }: { ahead: Ahead | null }) => {
  const sizes = useSizes();
  if (!ahead) return null;
  const [next] = ahead.junctions;
  const message = describeNext(ahead, next);

  return (
    <View style={styles.card}>
      {next ? (
        <>
          <Text
            maxFontSizeMultiplier={1.2}
            style={{
              fontSize: sizes.distance,
              fontWeight: '800',
              color: colors.text,
              fontVariant: ['tabular-nums'],
            }}
          >
            {formatAhead(next.distance)}
          </Text>
          {next.turns.map((turn) => (
            <TurnRow
              key={`${turn.trails.map(({ id }) => id).join()}${String(turn.angle)}`}
              turn={turn}
            />
          ))}
        </>
      ) : (
        <Text
          maxFontSizeMultiplier={1.2}
          style={{
            fontSize: sizes.name,
            fontWeight: '700',
            color: colors.text,
          }}
        >
          {message}
        </Text>
      )}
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
  turn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 44,
  },
});
