import { useWindowDimensions } from 'react-native';

/** Shortest side of the smallest tablets, by the usual Android and iPad convention. */
const TABLET_MIN = 600;

/**
 * - `overlay`: controls float over the map (a phone held upright).
 * - `beside` and `below`: controls sit next to the map and never cover it.
 */
export const useLayout = () => {
  const { width, height } = useWindowDimensions();
  const tablet = Math.min(width, height) >= TABLET_MIN;
  const landscape = width > height;
  const controls: 'overlay' | 'beside' | 'below' = landscape
    ? 'beside'
    : tablet
      ? 'below'
      : 'overlay';

  return { tablet, landscape, controls };
};
