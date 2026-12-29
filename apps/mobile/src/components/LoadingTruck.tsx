import { PALETTE } from '@romp/shared';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { colors } from '@/components/ui';
import {
  LOADING_LINES,
  TRUCK_BODY,
  TRUCK_BOX,
  TRUCK_GLASS,
  WHEEL,
  WHEEL_SPOKES,
} from '@/model/loadingTruck';

const GLASS = PALETTE.mapBackground.light;
const WIDTH = 160;
const SCALE = WIDTH / TRUCK_BOX.width;
const LINE_MS = 2_000;
const LINES = ['Building the hills', ...LOADING_LINES];

/** A truck bouncing along, while the hills are built. */
export const LoadingTruck = () => {
  const [bounce] = useState(() => new Animated.Value(0));
  const [roll] = useState(() => new Animated.Value(0));
  const [line, setLine] = useState(0);

  useEffect(() => {
    const timing = (value: Animated.Value, toValue: number, ms: number) =>
      Animated.timing(value, {
        toValue,
        duration: ms,
        easing: Easing.inOut((time) => Easing.ease(time)),
        useNativeDriver: true,
      });
    const moving = Animated.parallel([
      Animated.loop(
        Animated.sequence([timing(bounce, 1, 600), timing(bounce, 0, 600)]),
      ),
      Animated.loop(
        Animated.timing(roll, {
          toValue: 1,
          duration: 900,
          easing: (time) => Easing.linear(time),
          useNativeDriver: true,
        }),
      ),
    ]);
    const stay = { over: false };
    AccessibilityInfo.isReduceMotionEnabled()
      .then((still) => {
        if (!still && !stay.over) moving.start();
      })
      .catch(console.warn);
    const timer = setInterval(() => {
      setLine((before) => (before + 1) % LINES.length);
    }, LINE_MS);

    return () => {
      stay.over = true;
      moving.stop();
      clearInterval(timer);
    };
  }, [bounce, roll]);

  const spin = roll.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const size = WHEEL.radius * 2 * SCALE;

  return (
    <View
      accessible
      accessibilityLabel="Building the hills"
      style={styles.loading}
    >
      <View style={{ width: WIDTH, height: TRUCK_BOX.height * SCALE }}>
        <Animated.View
          style={{
            transform: [
              {
                translateY: bounce.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -3],
                }),
              },
            ],
          }}
        >
          <Svg
            width={WIDTH}
            height={TRUCK_BOX.height * SCALE}
            viewBox={`0 0 ${String(TRUCK_BOX.width)} ${String(TRUCK_BOX.height)}`}
          >
            {TRUCK_BODY.map((d) => (
              <Path key={d} d={d} fill={colors.onFill} />
            ))}
            <Path d={TRUCK_GLASS} fill={GLASS} />
          </Svg>
        </Animated.View>
        {WHEEL.centers.map((x) => (
          <Animated.View
            key={x}
            style={{
              position: 'absolute',
              left: (x - WHEEL.radius) * SCALE,
              top: (WHEEL.y - WHEEL.radius) * SCALE,
              transform: [{ rotate: spin }],
            }}
          >
            <Svg width={size} height={size} viewBox="-14 -14 28 28">
              <Circle r={WHEEL.radius} fill={colors.onFill} />
              <Path d={WHEEL_SPOKES} fill={GLASS} />
            </Svg>
          </Animated.View>
        ))}
      </View>
      <Text maxFontSizeMultiplier={1.3} style={styles.line}>
        {LINES[line]}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  loading: { alignItems: 'center', gap: 8 },
  line: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.onFill,
    textAlign: 'center',
  },
});
