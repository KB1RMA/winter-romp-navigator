import type { HTMLAttributes } from 'react';
import { classes } from './classes';
import styles from './Text.module.css';

type TextProps = HTMLAttributes<HTMLElement> & { as?: 'p' | 'span' | 'small' };

/** What matters less, such as an age or an explanation. */
export const Muted = ({ as: Tag = 'p', className, ...props }: TextProps) => (
  <Tag {...props} className={classes(styles.muted, className)} />
);

export const Warning = ({ as: Tag = 'p', className, ...props }: TextProps) => (
  <Tag {...props} className={classes(styles.warning, className)} />
);

/** Goes on every group and truck that is not real. */
export const SimulatedMark = () => (
  <b className={styles.simulated}>Simulated</b>
);

/** For screen readers only. */
export const Unseen = ({
  as: Tag = 'span',
  children,
}: {
  as?: 'span' | 'h1';
  children: string;
}) => <Tag className={styles.unseen}>{children}</Tag>;
