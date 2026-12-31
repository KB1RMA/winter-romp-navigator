import type { ComponentProps } from 'react';
import { classes } from './classes';
import styles from './Layout.module.css';

/** One thing under another. */
export const Stack = (props: Omit<ComponentProps<'div'>, 'className'>) => (
  <div {...props} className={styles.stack} />
);

/** A form inside something else, such as a card. See `CardForm`. */
export const StackForm = (props: Omit<ComponentProps<'form'>, 'className'>) => (
  <form noValidate {...props} className={styles.stack} />
);

/** Side by side, wrapping when there is no room. Buttons in it share the width. */
export const Row = ({ className, ...props }: ComponentProps<'div'>) => (
  <div {...props} className={classes(styles.row, className)} />
);
