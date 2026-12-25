import { Host } from '@expo/ui';
import { Column, Text, useMaterialColors } from '@expo/ui/jetpack-compose';
import {
  background,
  clip,
  fillMaxSize,
  fillMaxWidth,
  onGloballyPositioned,
  padding,
  Shapes,
  verticalScroll,
} from '@expo/ui/jetpack-compose/modifiers';
import { useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardTop } from '../hooks/useKeyboardTop';
import type { FormProps, SectionProps } from './formContainers';
import { colors } from './ui';

// `FieldGroup` only knows its own section component. It takes a wrapper, such as
// `Section` or any screen's own group of sections, for a single row, which nests
// cards and drops all but the first control. So Android draws its own.

export const rowPadding = [padding(16, 12, 16, 12)];

/** Wider than this, fields and buttons stretch too far, so the form sits centered. */
const MAX_WIDTH = 640;

// Not a lazy list: that one tells rows apart by position, so a section that appears takes
// the keyboard from the field below it. Forms here are short.
const FormList = ({ children }: FormProps) => {
  const theme = useMaterialColors();
  // The app draws edge to edge, so keep clear of the system's buttons.
  const { left, right, bottom } = useSafeAreaInsets();
  // Tabs sit below some forms, so only the part the keyboard really covers is taken off.
  // `imePadding` would take off its whole height and leave a gap the size of the tabs.
  const keyboardTop = useKeyboardTop();
  const { width } = useWindowDimensions();
  const margin = Math.max(16, Math.floor((width - MAX_WIDTH) / 2));
  const [listBottom, setListBottom] = useState(0);
  const covered =
    keyboardTop === null ? 0 : Math.max(0, Math.ceil(listBottom - keyboardTop));

  return (
    <Column
      verticalArrangement={{ spacedBy: 24 }}
      modifiers={[
        background(theme.surface),
        fillMaxSize(),
        onGloballyPositioned(({ y, height }) => {
          setListBottom(y + height);
        }),
        // Before the scrolling, so the keyboard shortens the list instead of covering it.
        padding(0, 0, 0, covered),
        verticalScroll(),
        padding(
          margin + Math.ceil(left),
          16,
          margin + Math.ceil(right),
          16 + Math.ceil(bottom),
        ),
      ]}
    >
      {children}
    </Column>
  );
};

export const Form = ({ children }: FormProps) => (
  // Always light, like the rest of the app. Android would follow the phone's dark theme.
  <Host style={{ flex: 1 }} colorScheme="light" seedColor={colors.forest}>
    <FormList>{children}</FormList>
  </Host>
);

export const Section = ({ title, footer, children }: SectionProps) => {
  const theme = useMaterialColors();

  return (
    <Column modifiers={[fillMaxWidth()]} verticalArrangement={{ spacedBy: 4 }}>
      {title ? (
        <Column modifiers={[padding(16, 0, 16, 8)]}>
          <Text
            color={theme.onSurfaceVariant}
            style={{ typography: 'titleMedium' }}
          >
            {title}
          </Text>
        </Column>
      ) : null}
      <Column
        modifiers={[
          fillMaxWidth(),
          clip(Shapes.RoundedCorner(20)),
          background(theme.surfaceContainer),
        ]}
      >
        {children}
      </Column>
      {footer ? (
        <Column modifiers={[padding(16, 4, 16, 0)]}>
          <Text color={colors.muted} style={{ fontSize: 13 }}>
            {footer}
          </Text>
        </Column>
      ) : null}
    </Column>
  );
};
