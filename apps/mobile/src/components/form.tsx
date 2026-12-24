import {
  Button as NativeButton,
  Column,
  FieldGroup,
  Host,
  ListItem,
  Picker,
  Row,
  Spacer,
  Switch,
  Text,
  TextInput,
  type TextInputProps,
  type TextInputRef,
} from '@expo/ui';
import { fillMaxWidth, width } from '@expo/ui/jetpack-compose/modifiers';
import {
  accessibilityHidden,
  controlSize,
  disabled as disabledOnIos,
  frame,
  listRowBackground,
  listRowInsets,
} from '@expo/ui/swift-ui/modifiers';
import { type ReactNode, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { colors, showError } from './ui';

// These draw SwiftUI controls on iOS and Material ones on Android.

const LABEL_WIDTH = 116;
const ios = Platform.OS === 'ios';

/** A whole screen of grouped settings-style rows. Put `Section`s in it. */
export const Form = ({ children }: { children: ReactNode }) => (
  <Host style={{ flex: 1 }} seedColor={colors.forest}>
    <FieldGroup>{children}</FieldGroup>
  </Host>
);

export const Section = ({
  title,
  footer,
  children,
}: {
  title?: string;
  footer?: string;
  children: ReactNode;
}) => (
  <FieldGroup.Section {...(title ? { title } : {})}>
    {children}
    {footer ? (
      <FieldGroup.SectionFooter>
        <Text textStyle={{ fontSize: 13, color: colors.muted }}>{footer}</Text>
      </FieldGroup.SectionFooter>
    ) : null}
  </FieldGroup.Section>
);

export const Paragraph = ({
  children,
  muted = false,
}: {
  children: string;
  muted?: boolean;
}) => (
  <Text textStyle={{ fontSize: 16, color: muted ? colors.muted : colors.text }}>
    {children}
  </Text>
);

/** Something to read: a title, an optional second line, and a value at the end. */
export const InfoRow = ({
  title,
  detail,
  value,
}: {
  title: string;
  detail?: string | undefined;
  value?: string;
}) => (
  <Row alignment="center" spacing={12}>
    <Column spacing={2}>
      <Text textStyle={{ fontSize: 17, color: colors.text }}>{title}</Text>
      {detail ? (
        <Text textStyle={{ fontSize: 14, color: colors.muted }}>{detail}</Text>
      ) : null}
    </Column>
    <Spacer flexible />
    {value ? (
      <Text textStyle={{ fontSize: 15, color: colors.muted }}>{value}</Text>
    ) : null}
  </Row>
);

/** The field being typed in, and who is waiting for it to let go of the keyboard. */
const typing: { field: TextInputRef | null; released: () => void } = {
  field: null,
  released: () => undefined,
};
const RELEASE_LIMIT_MS = 300;

/**
 * SwiftUI ends the app if a row disappears while its field has the keyboard, so let
 * go of it before anything that could change or close the screen.
 */
const releaseKeyboard = () =>
  new Promise<void>((resolve) => {
    if (!typing.field) {
      resolve();

      return;
    }

    typing.released = resolve;
    typing.field.blur();
    setTimeout(resolve, RELEASE_LIMIT_MS);
  });

/** Text entry. It keeps its own text, so change its `key` to reset it. */
export const TextRow = ({
  label,
  multiline = false,
  ...props
}: Omit<TextInputProps, 'value' | 'ref' | 'onFocus' | 'onBlur'> & {
  label: string;
}) => {
  const fieldRef = useRef<TextInputRef>(null);
  const tracking = {
    ref: fieldRef,
    onFocus: () => {
      typing.field = fieldRef.current;
    },
    onBlur: () => {
      // Moving to another field may report its focus first.
      if (typing.field === fieldRef.current) typing.field = null;
      typing.released();
    },
  };

  return multiline ? (
    <TextInput
      accessibilityLabel={label}
      placeholder={label}
      multiline
      numberOfLines={4}
      {...props}
      {...tracking}
    />
  ) : (
    <Row alignment="center" spacing={12}>
      <Text
        modifiers={
          ios
            ? [frame({ width: LABEL_WIDTH, alignment: 'leading' })]
            : [width(LABEL_WIDTH)]
        }
        textStyle={{ fontSize: 17 }}
      >
        {label}
      </Text>
      <TextInput accessibilityLabel={label} {...props} {...tracking} />
    </Row>
  );
};

export const SwitchRow = ({
  label,
  value,
  disabled = false,
  onChange,
}: {
  label: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => unknown;
}) => (
  <Switch
    label={label}
    value={value}
    disabled={disabled}
    onValueChange={(next) => {
      Promise.resolve(onChange(next)).catch(showError);
    }}
  />
);

export const PickerRow = <T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) => (
  <Row alignment="center" spacing={12}>
    <Text textStyle={{ fontSize: 17 }}>{label}</Text>
    <Spacer flexible />
    <Picker
      accessibilityLabel={label}
      selectedValue={value}
      onValueChange={(next) => {
        void releaseKeyboard().then(() => {
          onChange(next);
        });
      }}
    >
      {options.map((option) => (
        <Picker.Item
          key={option.value}
          label={option.label}
          value={option.value}
        />
      ))}
    </Picker>
  </Row>
);

type Action = {
  label: string;
  /** Replaces the label while the action runs, when that can take a while. */
  busyLabel?: string;
  onPress: () => unknown;
  disabled?: boolean;
};

/** Ignores more taps while an action runs, and reports failures. */
const useAction = ({
  label,
  busyLabel = label,
  onPress,
  disabled = false,
}: Action) => {
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);

    try {
      await releaseKeyboard();
      await onPress();
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  };

  return {
    blocked: disabled || busy,
    label: busy ? busyLabel : label,
    run: () => {
      void run();
    },
  };
};

/** The main thing to do on a screen. Give it a `Section` of its own. */
export const PrimaryButton = (action: Action) => {
  const { blocked, label, run } = useAction(action);

  return (
    <NativeButton
      onPress={run}
      disabled={blocked}
      modifiers={
        ios
          ? [
              controlSize('large'),
              // Fills the row itself, instead of sitting in a white card.
              listRowInsets({ top: 0, bottom: 0, leading: 0, trailing: 0 }),
              listRowBackground('#00000000'),
            ]
          : [fillMaxWidth()]
      }
    >
      <Text
        textStyle={{ fontSize: 17, fontWeight: '600', color: '#FFFFFF' }}
        modifiers={ios ? [frame({ maxWidth: Infinity })] : []}
      >
        {label}
      </Text>
    </NativeButton>
  );
};

/** A row that does something when tapped, or opens another screen with `opens`. */
export const ActionRow = ({
  danger = false,
  opens = false,
  detail,
  compact = false,
  swatch,
  ...action
}: Action & {
  danger?: boolean;
  opens?: boolean;
  detail?: string;
  /** Tighter, for a long list. */
  compact?: boolean;
  /** A small square of this color at the end. Say what it means in `detail` too. */
  swatch?: string;
}) => {
  const { blocked, label, run } = useAction(action);
  const color = blocked
    ? colors.muted
    : danger
      ? colors.danger
      : opens
        ? colors.text
        : colors.forest;

  return (
    <ListItem
      {...(blocked ? {} : { onPress: run })}
      {...(detail
        ? {
            supportingText: (
              <Text
                textStyle={{ fontSize: compact ? 13 : 14, color: colors.muted }}
              >
                {detail}
              </Text>
            ),
          }
        : {})}
      modifiers={
        ios
          ? [
              disabledOnIos(blocked),
              ...(compact
                ? [
                    listRowInsets({
                      top: 2,
                      bottom: 2,
                      leading: 16,
                      trailing: 16,
                    }),
                  ]
                : []),
            ]
          : []
      }
      trailing={
        opens ? (
          <Row alignment="center" spacing={12}>
            {swatch ? (
              <Row
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 5,
                  borderWidth: 1,
                  borderColor: colors.muted,
                  backgroundColor: swatch,
                }}
              >
                <Spacer flexible />
              </Row>
            ) : null}
            <Text
              modifiers={ios ? [accessibilityHidden()] : []}
              textStyle={{ fontSize: 20, color: colors.muted }}
            >
              ›
            </Text>
          </Row>
        ) : null
      }
    >
      <Text textStyle={{ fontSize: compact ? 16 : 17, color }}>{label}</Text>
    </ListItem>
  );
};
