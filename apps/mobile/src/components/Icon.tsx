import { type SFSymbol, SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { usePlainColor } from './colors';

type Names = Extract<
  ComponentProps<typeof SymbolView>['name'],
  { android?: unknown }
>;

const symbol = (ios: SFSymbol, android: NonNullable<Names['android']>) => ({
  ios,
  android,
  web: android,
});

/** SF Symbols on iOS and Material Symbols on Android, under one name each. */
const icons = {
  area: symbol('viewfinder', 'fit_screen'),
  arrowUp: symbol('arrow.up', 'arrow_upward'),
  ban: symbol('nosign', 'block'),
  car: symbol('car.fill', 'directions_car'),
  chevronDown: symbol('chevron.down', 'keyboard_arrow_down'),
  chevronUp: symbol('chevron.up', 'keyboard_arrow_up'),
  close: symbol('xmark', 'close'),
  contours: symbol('line.3.horizontal', 'stacked_line_chart'),
  cube: symbol('cube.fill', 'deployed_code'),
  easy: symbol('leaf.fill', 'eco'),
  flag: symbol('flag.fill', 'flag'),
  hills: symbol('chart.line.uptrend.xyaxis', 'trending_up'),
  layers: symbol('square.3.layers.3d', 'layers'),
  link: symbol('link', 'link'),
  map: symbol('map.fill', 'map'),
  navigate: symbol('location.north.fill', 'navigation'),
  noEntry: symbol('minus.circle.fill', 'do_not_disturb_on'),
  photo: symbol('photo.fill', 'image'),
  refresh: symbol('arrow.clockwise', 'refresh'),
  settings: symbol('gearshape.fill', 'settings'),
  terrain: symbol('mountain.2.fill', 'landscape'),
  trails: symbol('point.topleft.down.to.point.bottomright.curvepath', 'route'),
  warning: symbol('exclamationmark.triangle.fill', 'warning'),
  water: symbol('water.waves', 'water'),
};

export type IconName = keyof typeof icons;

export const Icon = ({
  name,
  size,
  color,
}: {
  name: IconName;
  size: number;
  color: string;
}) => {
  const tintColor = usePlainColor(color);

  return <SymbolView name={icons[name]} size={size} tintColor={tintColor} />;
};
