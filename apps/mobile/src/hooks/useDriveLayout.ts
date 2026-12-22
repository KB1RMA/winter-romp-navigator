import { useWindowDimensions } from 'react-native';
import { useLayout } from '@/hooks/useLayout';

const between = (low: number, value: number, high: number) =>
  Math.round(Math.min(high, Math.max(low, value)));

/** How the driving view divides the screen. The map is always the bigger part. */
export const useDriveLayout = () => {
  const { width } = useWindowDimensions();
  const { tablet, landscape } = useLayout();
  /** Width of the cards beside the map, on a screen held sideways. */
  const column = tablet
    ? between(300, width * 0.4, 520)
    : between(280, width * 0.35, 320);

  return {
    tablet,
    landscape,
    column,
    /** Room for text to read from the driver's seat. A tablet sits further away than a phone in the hand. */
    large: tablet && (!landscape || column >= 380),
  };
};
