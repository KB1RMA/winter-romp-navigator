import { Animated, Pressable, StyleSheet, Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { changeMapUp } from '@/actions/mapActions';
import { colors, showError } from '@/components/ui';
import { headingLetters, type MapUp } from '@/model/driveView';

type Props = {
  up: MapUp;
  /** Where north is on the screen, in degrees. */
  north: Animated.Value;
  course: number | null;
  current: boolean;
  /** For a tablet, which sits further away. */
  tablet: boolean;
  onChange: () => void;
};

/**
 * The letters say which way the truck is heading, and the red pointer on the rim shows north. Tapping switches between
 * heading up and north up; it is dark while north up, like any button that is switched on.
 */
export const Compass = ({
  up,
  north,
  course,
  current,
  tablet,
  onChange,
}: Props) => {
  const letters = headingLetters(course, current);
  // As small as the other round buttons: the map matters more.
  const size = tablet ? 68 : 52;
  const locked = up === 'north';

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
        styles.round,
        { width: size, height: size, borderRadius: size / 2 },
        locked && { backgroundColor: colors.forest },
        pressed && { opacity: 0.7 },
      ]}
      onPress={() => {
        changeMapUp(locked ? 'heading' : 'north').catch(showError);
        onChange();
      }}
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
          <Path
            d="M32 1 L41 15 L23 15 Z"
            fill={locked ? '#FF8787' : colors.danger}
          />
        </Svg>
      </Animated.View>
      <Text
        maxFontSizeMultiplier={1}
        style={{
          fontSize: size * 0.34,
          fontWeight: '800',
          color: locked ? colors.card : colors.text,
        }}
      >
        {letters ?? '?'}
      </Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  round: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
});
