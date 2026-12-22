import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';

/** Only in iOS builds made since `modules/map-tilt` was added. Without it the map keeps its own, fussier tilt. */
const TiltView = requireOptionalNativeModule('MapTilt')
  ? requireNativeView<ViewProps>('MapTilt')
  : View;

/** Lets two fingers at any comfortable distance tilt the map inside. */
export const MapTilt = ({ children }: { children: ReactNode }) => (
  <TiltView style={{ flex: 1 }}>{children}</TiltView>
);
