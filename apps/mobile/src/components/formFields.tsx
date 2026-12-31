/** Rows of a `Form` that belong to react-hook-form. The schemas are in packages/shared/src/forms.ts. */
import type { ComponentProps } from 'react';
import {
  type Control,
  type FieldPathByValue,
  type FieldValues,
  useController,
} from 'react-hook-form';
import { PickerRow, SwitchRow, TextRow } from './form';

type Bound<Values extends FieldValues, Value, Output> = {
  control: Control<Values, unknown, Output>;
  name: FieldPathByValue<Values, Value>;
};

/** Text entry. Change its `key` after resetting the form: the row keeps its own text. */
export const TextField = <Values extends FieldValues, Output>({
  control,
  name,
  ...props
}: Bound<Values, string, Output> &
  Omit<ComponentProps<typeof TextRow>, 'defaultValue' | 'onChangeText'>) => {
  const { field } = useController({ control, name });

  return (
    <TextRow
      {...props}
      defaultValue={field.value}
      onChangeText={field.onChange}
    />
  );
};

export const PickerField = <
  Values extends FieldValues,
  Output,
  Value extends string | number,
>({
  control,
  name,
  ...props
}: Bound<Values, Value, Output> & {
  label: string;
  options: readonly { value: Value; label: string }[];
}) => {
  const { field } = useController({ control, name });

  return (
    <PickerRow<Value>
      {...props}
      value={field.value}
      onChange={field.onChange}
    />
  );
};

export const SwitchField = <Values extends FieldValues, Output>({
  control,
  name,
  label,
}: Bound<Values, boolean, Output> & { label: string }) => {
  const { field } = useController({ control, name });

  return (
    <SwitchRow label={label} value={field.value} onChange={field.onChange} />
  );
};

/** The first message among a form's errors, which nest as its fields do. */
const firstMessage = (errors: unknown): string | undefined => {
  if (typeof errors !== 'object' || errors === null) return undefined;
  if ('message' in errors && typeof errors.message === 'string')
    return errors.message;

  return Object.values(errors)
    .map(firstMessage)
    .find((message) => message !== undefined);
};

/** For `handleSubmit`: the button that was pressed shows what is wrong. */
export const refuse = (errors: unknown) => {
  throw new Error(firstMessage(errors) ?? 'Check what you typed.');
};
