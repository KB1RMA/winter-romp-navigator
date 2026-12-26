import { Appearance, DynamicColorIOS, Platform } from 'react-native';
import palette from './palette.json';

type Name = keyof typeof palette;

// Android keeps the theme it started with. After a live change, React Native goes on drawing
// text in the old colors, and a driver could not read it.
const startedIn =
  Platform.OS === 'android' && Appearance.getColorScheme() === 'dark'
    ? 'dark'
    : 'light';
// So that headers and Material controls hold still with the rest.
if (Platform.OS === 'android') Appearance.setColorScheme(startedIn);

// iOS switches these itself, so styles can stay static.
const themed = (name: Name): string => {
  const { light, dark } = palette[name];

  // Typed as a string, since style props and `@expo/ui` take either.
  return Platform.OS === 'ios'
    ? (DynamicColorIOS({ light, dark }) as unknown as string)
    : palette[name][startedIn];
};

export const colors = Object.fromEntries(
  (Object.keys(palette) as Name[]).map((name) => [name, themed(name)]),
) as Record<Name, string>;

/** For what takes only a plain color, and so cannot follow the theme. */
export const BRAND_COLOR = palette.forest.light;
