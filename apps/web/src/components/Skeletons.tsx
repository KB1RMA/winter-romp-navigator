import { LoadingTruck } from './LoadingTruck';
import styles from './Skeletons.module.css';

/** Placeholders shaped like what is coming. They must never look like real trails or facts. */
const Bar = ({ size }: { size: 'title' | 'line' | 'short' | 'block' }) => (
  <div className={`${styles.bone} ${styles[size]}`} />
);

export const MapSkeleton = () => (
  <div className={`${styles.mapSkeleton} ${styles.bone}`} role="status">
    <LoadingTruck />
    <span className={styles.hidden}>Loading the map</span>
  </div>
);

export const TrailSkeleton = () => (
  <section className="panel" role="status" aria-label="Loading the trail">
    <Bar size="title" />
    <Bar size="line" />
    <Bar size="block" />
    <Bar size="short" />
  </section>
);

export const ButtonsSkeleton = () => (
  <section className="panel" role="status" aria-label="Loading">
    <Bar size="title" />
    <Bar size="title" />
    <Bar size="line" />
  </section>
);
