import { HeaderHeightContext } from 'expo-router/react-navigation';
import { use } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** How far down a full-screen map is covered: by its see-through header, or else by the status bar. */
export const useTopEdge = () => {
  const { top } = useSafeAreaInsets();

  return Math.max(top, use(HeaderHeightContext) ?? 0);
};
