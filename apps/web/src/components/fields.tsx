/**
 * Form fields that say what is wrong with them. Spread react-hook-form's `register` into one, and
 * give it the message from the shared schema: see packages/shared/src/forms.ts.
 */
import { type ComponentProps, type ReactNode, useId } from 'react';

type Labeled = { label: string; error?: string | undefined };

type FieldProps = Labeled & {
  children: (described: {
    'aria-invalid': boolean;
    'aria-describedby': string | undefined;
  }) => ReactNode;
};

const Field = ({ label, error, children }: FieldProps) => {
  const id = useId();

  return (
    <>
      <label>
        {label}
        {children({
          'aria-invalid': Boolean(error),
          'aria-describedby': error ? id : undefined,
        })}
      </label>
      {error ? (
        <p id={id} className="warning" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
};

export const TextField = ({
  label,
  error,
  ...props
}: Labeled & ComponentProps<'input'>) => (
  <Field label={label} error={error}>
    {(described) => <input {...props} {...described} />}
  </Field>
);

export const TextAreaField = ({
  label,
  error,
  ...props
}: Labeled & ComponentProps<'textarea'>) => (
  <Field label={label} error={error}>
    {(described) => <textarea rows={3} {...props} {...described} />}
  </Field>
);

export const SelectField = ({
  label,
  error,
  ...props
}: Labeled & ComponentProps<'select'>) => (
  <Field label={label} error={error}>
    {(described) => <select {...props} {...described} />}
  </Field>
);
