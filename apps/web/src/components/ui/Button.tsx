import { createLink } from '@tanstack/react-router';
import { type ComponentProps, useState } from 'react';
import styles from './Button.module.css';
import { classes } from './classes';

/** `round` is for an icon alone over the map: give it an `aria-label`. */
type Look = { look?: 'danger' | 'round' };

const classOf = (look: Look['look'], className: string | undefined) =>
  classes(styles.button, look && styles[look], className);

export const Button = ({
  look,
  className,
  type = 'button',
  ...props
}: Look & ComponentProps<'button'>) => (
  <button {...props} type={type} className={classOf(look, className)} />
);

/** Leads out of the map, such as to the account pages. */
export const ButtonAnchor = ({
  look,
  className,
  children,
  ...props
}: Look & ComponentProps<'a'>) => (
  <a {...props} className={classOf(look, className)}>
    {children}
  </a>
);

/** Leads to another view. */
export const ButtonLink = createLink(ButtonAnchor);

/** For what cannot be undone: the first press asks, the second does it. */
export const ConfirmButton = ({
  label,
  disabled = false,
  onConfirm,
}: {
  label: string;
  disabled?: boolean;
  onConfirm: () => void;
}) => {
  const [asking, setAsking] = useState(false);

  return asking ? (
    <>
      <Button
        look="danger"
        disabled={disabled}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >{`Yes, ${label.toLowerCase()}`}</Button>
      <Button
        onClick={() => {
          setAsking(false);
        }}
      >
        Cancel
      </Button>
    </>
  ) : (
    <Button
      disabled={disabled}
      onClick={() => {
        setAsking(true);
      }}
    >
      {label}
    </Button>
  );
};
