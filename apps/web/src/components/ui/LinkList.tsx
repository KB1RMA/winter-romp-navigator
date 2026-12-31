import type { ReactNode } from 'react';
import styles from './LinkList.module.css';

/** A list where each item is a link with a name and what to know about it. */
export const LinkList = ({ children }: { children: ReactNode }) => (
  <ul className={styles.list}>{children}</ul>
);
