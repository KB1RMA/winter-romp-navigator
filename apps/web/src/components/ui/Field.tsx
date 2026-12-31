/**
 * Fields that say what is wrong with them. In a form, spread react-hook-form's `register` into one,
 * and give it the message from the shared schema: see packages/shared/src/forms.ts.
 */
import { type ComponentProps, type ReactNode, useId } from 'react';
import styles from './Field.module.css';
import { Warning } from './Text';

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
      <label className={styles.field}>
        {label}
        {children({
          'aria-invalid': Boolean(error),
          'aria-describedby': error ? id : undefined,
        })}
      </label>
      {error ? (
        <Warning id={id} role="alert">
          {error}
        </Warning>
      ) : null}
    </>
  );
};

export const TextField = ({
  label,
  error,
  ...props
}: Labeled & Omit<ComponentProps<'input'>, 'className'>) => (
  <Field label={label} error={error}>
    {(described) => (
      <input {...props} {...described} className={styles.control} />
    )}
  </Field>
);

export const TextAreaField = ({
  label,
  error,
  ...props
}: Labeled & Omit<ComponentProps<'textarea'>, 'className'>) => (
  <Field label={label} error={error}>
    {(described) => (
      <textarea rows={3} {...props} {...described} className={styles.control} />
    )}
  </Field>
);

export const SelectField = ({
  label,
  error,
  ...props
}: Labeled & Omit<ComponentProps<'select'>, 'className'>) => (
  <Field label={label} error={error}>
    {(described) => (
      <select {...props} {...described} className={styles.control} />
    )}
  </Field>
);
