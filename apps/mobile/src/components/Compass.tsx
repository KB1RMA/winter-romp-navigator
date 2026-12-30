import { PALETTE } from '@romp/shared';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { changeMapUp } from '@/actions/mapActions';
import { colors, showError } from '@/components/ui';
import { useAppState } from '@/hooks/useAppState';
import { useLayout } from '@/hooks/useLayout';
import { useTopEdge } from '@/hooks/useTopEdge';
import { headingLetters, type MapUp } from '@/model/driveView';

/** Any flatter and the letters cannot be read. */
const MAX_LEAN = 60;

type Props = {
  up: MapUp;
  /** Where north is on the screen, in degrees. */
  north: Animated.Value;
  /** How far the camera leans over the land, in degrees. Zero or missing on a map seen from above. */
  tilt?: Animated.Value;
  course: number | null;
  current: boolean;
  /** For a tablet, which sits further away. */
  tablet: boolean;
  onChange: () => unknown;
};

/**
 * The letters say which way the truck is heading, and the red pointer on the rim shows north. With no heading, a needle
 * shows north instead. Tapping switches between heading up and north up; it is dark while north up, like any button
 * that is switched on.
 */
export const Compass = ({
  up,
  north,
  tilt,
  course,
  current,
  tablet,
  onChange,
}: Props) => {
  const letters = headingLetters(course, current);
  // As small as the other round buttons: the map matters more.
  const size = tablet ? 68 : 52;
  const locked = up === 'north';
  const northColor = locked ? PALETTE.dangerText.dark : colors.dangerText;
  const south = locked ? colors.onFill : colors.muted;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${letters ? `Heading ${letters}` : 'Heading unknown'}. ${
        locked ? 'North is up' : 'Your heading is up'
      }`}
      accessibilityHint={
        locked ? 'Turns the map with the truck' : 'Keeps north at the top'
      }
      style={({ pressed }) => [
        { width: size, height: size },
        pressed && { opacity: 0.7 },
      ]}
      onPress={async () => {
        changeMapUp(locked ? 'heading' : 'north').catch(showError);

        try {
          await onChange();
        } catch (error) {
          showError(error);
        }
      }}
    >
      {/* The face leans with the land. What can be tapped stays round and full size. */}
      <Animated.View
        style={[
          styles.round,
          { width: size, height: size, borderRadius: size / 2 },
          locked && styles.locked,
          tilt && {
            transform: [
              { perspective: size * 4 },
              {
                rotateX: tilt.interpolate({
                  inputRange: [0, MAX_LEAN],
                  outputRange: ['0deg', `${String(MAX_LEAN)}deg`],
                  extrapolate: 'clamp',
                }),
              },
            ],
          },
        ]}
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              transform: [
                {
                  rotate: north.interpolate({
                    inputRange: [-360, 360],
                    outputRange: ['-360deg', '360deg'],
                  }),
                },
              ],
            },
          ]}
        >
          <Svg width={size} height={size} viewBox="0 0 64 64">
            {letters ? (
              <Path d="M32 1 L41 15 L23 15 Z" fill={northColor} />
            ) : (
              // With no heading to spell out, the whole face points north.
              <>
                <Path d="M32 8 L42 32 L22 32 Z" fill={northColor} />
                <Path d="M32 56 L42 32 L22 32 Z" fill={south} />
              </>
            )}
          </Svg>
        </Animated.View>
        {letters ? (
          <Text
            maxFontSizeMultiplier={1}
            style={{
              fontSize: size * 0.34,
              fontWeight: '800',
              color: locked ? colors.onFill : colors.text,
            }}
          >
            {letters}
          </Text>
        ) : null}
      </Animated.View>
    </Pressable>
  );
};

type MapCompassProps = Pick<
  Props,
  'north' | 'tilt' | 'course' | 'current' | 'onChange'
>;

/** Among a map's round buttons, where there is no height for it in the corner. */
export const MapCompass = (props: MapCompassProps) => {
  const { mapUp } = useAppState();
  const { tablet } = useLayout();

  return <Compass {...props} up={mapUp} tablet={tablet} />;
};

/** The compass where most maps have it: at the top right. */
export const CornerCompass = (props: MapCompassProps) => {
  const insets = useSafeAreaInsets();
  const top = useTopEdge();

  return (
    <View style={[styles.corner, { top: top + 10, right: insets.right + 12 }]}>
      <MapCompass {...props} />
    </View>
  );
};

const styles = StyleSheet.create({
  corner: { position: 'absolute' },
  round: {
    alignItems: 'center',
    justifyContent: 'center',
    // See-through, so the map under it still shows.
    backgroundColor: colors.compassFace,
  },
  /** `colors.forest`, as see-through as the rest. */
  locked: { backgroundColor: colors.compassLocked },
});
