import styles from './Swatch.module.css';

/** The color a trail has on the map. */
export const Swatch = ({ color }: { color: string }) => (
  <i className={styles.swatch} style={{ background: color }} />
);
