import type { ComponentProps } from 'react';
import styles from './Card.module.css';
import { classes } from './classes';

/** A list of `Card`s. */
export const Cards = (props: Omit<ComponentProps<'ul'>, 'className'>) => (
  <ul {...props} className={styles.cards} />
);

export const Card = ({
  tone,
  ...props
}: { tone?: 'stale' | 'simulated' | undefined } & Omit<
  ComponentProps<'li'>,
  'className'
>) => <li {...props} className={classes(styles.card, tone && styles[tone])} />;

/** One that is not in a list. */
export const CardBox = (props: Omit<ComponentProps<'div'>, 'className'>) => (
  <div {...props} className={styles.card} />
);

/** The shared schemas check it, not the browser: see packages/shared/src/forms.ts. */
export const CardForm = (props: Omit<ComponentProps<'form'>, 'className'>) => (
  <form noValidate {...props} className={styles.card} />
);
