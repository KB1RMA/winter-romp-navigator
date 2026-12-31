import { LoadingTruck } from './LoadingTruck';
import styles from './Skeletons.module.css';
import { PanelFrame, Unseen } from './ui';

/** Placeholders shaped like what is coming. They must never look like real trails or facts. */
const Bar = ({ size }: { size: 'title' | 'line' | 'short' | 'block' }) => (
  <div className={`${styles.bone} ${styles[size]}`} />
);

export const MapSkeleton = () => (
  <div className={`${styles.mapSkeleton} ${styles.bone}`} role="status">
    <LoadingTruck />
    <Unseen>Loading the map</Unseen>
  </div>
);

export const TrailSkeleton = () => (
  <PanelFrame role="status" aria-label="Loading the trail">
    <Bar size="title" />
    <Bar size="line" />
    <Bar size="block" />
    <Bar size="short" />
  </PanelFrame>
);

export const ButtonsSkeleton = () => (
  <PanelFrame role="status" aria-label="Loading">
    <Bar size="title" />
    <Bar size="title" />
    <Bar size="line" />
  </PanelFrame>
);
