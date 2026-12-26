import {
  DynamicColorIOS,
  Platform,
  PlatformColor,
  useColorScheme,
} from 'react-native';
import palette from './palette.json';

type Name = keyof typeof palette;

// The system switches these between light and dark itself, so styles can stay static.
// Android reads them from resources that `plugins/with-theme-colors` writes.
const themed = (name: Name): string => {
  const { light, dark } = palette[name];

  // Typed as strings, since style props and `@expo/ui` take either.
  if (Platform.OS === 'ios')
    return DynamicColorIOS({ light, dark }) as unknown as string;
  if (Platform.OS === 'android')
    return PlatformColor(`@color/romp_${name}`) as unknown as string;

  return light;
};

export const colors = Object.fromEntries(
  (Object.keys(palette) as Name[]).map((name) => [name, themed(name)]),
) as Record<Name, string>;

const names = new Map(
  (Object.keys(palette) as Name[]).map((name) => [colors[name], name]),
);

/**
 * The plain color for the theme showing now. For Android's symbols, which are drawn as text
 * that keeps a themed color's old value when the theme changes.
 */
export const usePlainColor = (color: string) => {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const name = names.get(color);

  return Platform.OS === 'android' && name ? palette[name][scheme] : color;
};

/** For what takes only a plain color, and so cannot follow the theme. */
export const BRAND_COLOR = palette.forest.light;
