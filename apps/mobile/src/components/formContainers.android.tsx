import { Host } from '@expo/ui';
import {
  Column,
  LazyColumn,
  Text,
  useMaterialColors,
} from '@expo/ui/jetpack-compose';
import {
  background,
  clip,
  fillMaxWidth,
  padding,
  Shapes,
} from '@expo/ui/jetpack-compose/modifiers';
import type { FormProps, SectionProps } from './formContainers';
import { colors } from './ui';

// `FieldGroup` only knows its own section component. It takes a wrapper, such as
// `Section` or any screen's own group of sections, for a single row, which nests
// cards and drops all but the first control. So Android draws its own.

export const rowPadding = [padding(16, 12, 16, 12)];

const FormList = ({ children }: FormProps) => {
  const theme = useMaterialColors();

  return (
    <LazyColumn
      verticalArrangement={{ spacedBy: 24 }}
      contentPadding={{ start: 16, end: 16, top: 16, bottom: 16 }}
      modifiers={[background(theme.surface)]}
    >
      {children}
    </LazyColumn>
  );
};

export const Form = ({ children }: FormProps) => (
  <Host style={{ flex: 1 }} seedColor={colors.forest}>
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
