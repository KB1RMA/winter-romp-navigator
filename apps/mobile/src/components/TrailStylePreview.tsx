import { RADIUS } from '@romp/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { G, Path, Text } from 'react-native-svg';
import { useLayout } from '@/hooks/useLayout';
import { flatLook, styledLook } from '@/model/mapStyle';
import { trailLegend } from '@/model/trailLegend';
import { groundBrightness, type TrailStyle } from '@/model/trailStyle';

const EDGE = '#10160F';
/** About the terrain picture's color. */
const GROUND = [107, 117, 109];
/** Widths as at a middling zoom, between the far and near ends of a look. */
const between = ([far, near]: [number, number]) => far + (near - far) * 0.6;

const Line = ({
  d,
  color,
  width,
  opacity = 1,
}: {
  d: string;
  color: string;
  width: number;
  opacity?: number;
}) => (
  <Path
    d={d}
    fill="none"
    stroke={color}
    strokeWidth={width}
    strokeOpacity={opacity}
    strokeLinecap="round"
  />
);

/** Words as the map draws them: light, with a dark halo. */
const Halo = ({
  x,
  y,
  size,
  color = '#FFFFFF',
  children,
}: {
  x: number;
  y: number;
  size: number;
  color?: string;
  children: string;
}) => {
  const text = { x, y, fontSize: size, fontWeight: '600' as const };

  return (
    <>
      <Text {...text} stroke={EDGE} strokeWidth={5} strokeLinejoin="round">
        {children}
      </Text>
      <Text {...text} fill={color}>
        {children}
      </Text>
    </>
  );
};

/**
 * One sample trail for each color, named for what it means, at the sizes of the driving view. The first is the chosen
 * one, the second runs one way and the third is not confirmed.
 */
export const TrailStylePreview = ({ style }: { style: TrailStyle }) => {
  const { tablet } = useLayout();
  const [width, setWidth] = useState(0);
  const look = styledLook(flatLook(true, tablet), style);
  const line = between(look.lineWidth);
  const casing = between(look.casingWidth);
  const arrow = 60 * look.oneWayIcon;
  const name = look.nameSize;
  const row = name + Math.max(casing, arrow) + 18;
  const legend = trailLegend(style.colors);
  const brightness = groundBrightness[style.background];
  const ground = GROUND.map((part) => Math.round(part * brightness)).join(',');

  return (
    <View
      accessible
      accessibilityLabel={`Preview. ${legend
        .map(({ meaning, name: color }) => `${meaning}: ${color}.`)
        .join(' ')}`}
      onLayout={({ nativeEvent }) => {
        setWidth(nativeEvent.layout.width);
      }}
      style={[styles.ground, { backgroundColor: `rgb(${ground})` }]}
    >
      {width > 0 ? (
        <Svg width={width} height={row * legend.length + 8}>
          {legend.map(({ color, meaning, name: colorName }, index) => {
            const y = row * (index + 1) - casing / 2;
            const d = `M 16 ${String(y)} C ${String(width * 0.35)} ${String(y - 9)}, ${String(width * 0.65)} ${String(y + 9)}, ${String(width - 16)} ${String(y)}`;
            const chosen = index === 0;

            return (
              <G key={meaning}>
                {chosen && style.highlight === 'glow'
                  ? [20, 14, 8].map((spread) => (
                      <Line
                        key={spread}
                        d={d}
                        color="#FFF200"
                        width={casing + spread}
                        opacity={0.35}
                      />
                    ))
                  : null}
                <Line
                  d={d}
                  color={
                    chosen && style.highlight === 'edge' ? '#FFFFFF' : EDGE
                  }
                  width={casing}
                />
                <Line d={d} color={color} width={line} />
                {index === 1
                  ? [0.3, 0.55, 0.8].map((along) => (
                      <Path
                        key={along}
                        // The map's one-way chevron.
                        d="M -18 -25 L -2 -25 L 19 0 L -2 25 L -18 25 L 3 0 Z"
                        transform={`translate(${String(width * along)} ${String(y)}) scale(${String(arrow / 60)})`}
                        fill="#FFFFFF"
                        stroke={EDGE}
                        strokeWidth={5}
                      />
                    ))
                  : null}
                {index === 2 ? (
                  <Halo
                    x={width * 0.75}
                    y={y + 6 * look.textScale}
                    size={18 * look.textScale}
                    color="#FFD43B"
                  >
                    ?
                  </Halo>
                ) : null}
                <Halo x={16} y={y - casing / 2 - 8} size={name}>
                  {`${meaning}: ${colorName.toLowerCase()}`}
                </Halo>
              </G>
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  ground: { borderRadius: RADIUS.card, overflow: 'hidden' },
});
