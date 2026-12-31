import styles from './Badge.module.css';
import { classes } from './classes';

/** How many wait for an answer. */
export const Badge = ({
  count,
  className,
}: {
  count: number;
  className?: string | undefined;
}) => <span className={classes(styles.badge, className)}>{count}</span>;
