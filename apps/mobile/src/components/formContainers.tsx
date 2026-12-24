import { FieldGroup, Host, Text } from '@expo/ui';
import type { ReactNode } from 'react';
import { colors } from './ui';

export type FormProps = { children: ReactNode };
export type SectionProps = {
  title?: string;
  footer?: string;
  children: ReactNode;
};

/** Space around a row's content. SwiftUI's form adds its own. */
export const rowPadding: never[] = [];

/** A whole screen of grouped settings-style rows. Put `Section`s in it. */
export const Form = ({ children }: FormProps) => (
  <Host style={{ flex: 1 }} seedColor={colors.forest}>
    <FieldGroup>{children}</FieldGroup>
  </Host>
);

export const Section = ({ title, footer, children }: SectionProps) => (
  <FieldGroup.Section {...(title ? { title } : {})}>
    {children}
    {footer ? (
      <FieldGroup.SectionFooter>
        <Text textStyle={{ fontSize: 13, color: colors.muted }}>{footer}</Text>
      </FieldGroup.SectionFooter>
    ) : null}
  </FieldGroup.Section>
);
