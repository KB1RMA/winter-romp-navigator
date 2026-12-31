import type { HTMLAttributes } from 'react';
import styles from './Notice.module.css';

/** Says something over the map. */
export const Notice = ({
  as: Tag = 'p',
  ...props
}: Omit<HTMLAttributes<HTMLElement>, 'className'> & { as?: 'p' | 'div' }) => (
  <Tag {...props} className={styles.notice} />
);
