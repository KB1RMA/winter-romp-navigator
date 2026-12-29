import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { colors } from '@/components/ui';
import { gradesOf, type Height, steepness } from '@/model/hills';

/** By steepness. Climbs are warm and descents blue, so they differ even at a glance. */
const CLIMB = ['#8A9A83', '#F08C00', colors.climbSteep];
const DESCENT = ['#8A9A83', '#339AF0', colors.descentSteep];
/** Never stretch less than this over the whole chart, or flat ground would look like hills. */
const MIN_RANGE_FT = 60;

type Props = {
  heights: Height[];
  height: number;
  /** Meters the full width stands for. Longer than the ground when the trail ends first. */
  range: number;
  label: string;
  /** Draws the truck at the left edge. */
  truck?: boolean;
  /** Meters to the next junction. The ground after it is faded: the driver may turn off. */
  junction?: number | null;
};

/** The ground from the side, steep parts colored. It is stretched upward, so always show the grade in words with it. */
export const ElevationChart = ({
  heights,
  height,
  range,
  label,
  truck = false,
  junction = null,
}: Props) => {
  const [width, setWidth] = useState(0);
  const feet = heights.map((point) => point.feet);
  const low = Math.min(...feet);
  const scale = (height - 16) / Math.max(MIN_RANGE_FT, Math.max(...feet) - low);
  const inset = truck ? 8 : 2;
  const x = (at: number) => inset + (at / range) * (width - inset * 2);
  const y = (value: number) => height - 6 - (value - low) * scale;
  const grades = gradesOf(heights);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ height }}
      onLayout={({ nativeEvent }) => {
        setWidth(nativeEvent.layout.width);
      }}
    >
      {width > 0 ? (
        <Svg width={width} height={height}>
          {heights.slice(1).map((to, index) => {
            const from = heights[index] ?? to;
            const grade = ((grades[index] ?? 0) + (grades[index + 1] ?? 0)) / 2;
            const color =
              (grade > 0 ? CLIMB : DESCENT)[steepness(grade)] ?? colors.muted;
            const faded = junction !== null && from.at >= junction;
            const line = `M${String(x(from.at))} ${String(y(from.feet))} L${String(x(to.at))} ${String(y(to.feet))}`;

            return (
              <Path
                key={from.at}
                d={`${line} L${String(x(to.at))} ${String(height)} L${String(x(from.at))} ${String(height)} Z`}
                fill={color}
                fillOpacity={faded ? 0.3 : 0.85}
              />
            );
          })}
          {junction !== null && junction < range ? (
            <Line
              x1={x(junction)}
              x2={x(junction)}
              y1={0}
              y2={height}
              stroke={colors.junction}
              strokeWidth={3}
              strokeDasharray="5 4"
            />
          ) : null}
          {truck && heights[0] ? (
            <Circle
              cx={x(0)}
              cy={y(heights[0].feet)}
              r={6}
              fill={colors.orange}
              stroke={colors.onFill}
              strokeWidth={2}
            />
          ) : null}
        </Svg>
      ) : null}
    </View>
  );
};
