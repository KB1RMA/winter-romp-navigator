import { LoadingTruck } from './LoadingTruck';

/** Placeholders shaped like what is coming. They must never look like real trails or facts. */
const Bar = ({ size }: { size: 'title' | 'line' | 'short' | 'block' }) => (
  <div className={`bone ${size}`} />
);

export const MapSkeleton = () => (
  <div className="map-skeleton bone" role="status">
    <LoadingTruck />
    <span className="hidden">Loading the map</span>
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

export const HistorySkeleton = () => (
  <section className="panel" role="status" aria-label="Loading the map history">
    <Bar size="title" />
    <Bar size="short" />
    <Bar size="line" />
    <Bar size="line" />
    <Bar size="line" />
  </section>
);
