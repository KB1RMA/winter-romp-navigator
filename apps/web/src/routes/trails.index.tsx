import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { placeObstacleId } from '@romp/shared';
import { formatMiles, lengthMiles } from '@/model/geo';
import { directionLabels, trailColor, trailWarnings } from '@/model/trailFacts';
import { type ListSort, listTrails } from '@/model/trailList';
import { resolveTrailStyle } from '@/model/trailStyle';
import { Panel } from '../components/ui';
import { useMapData } from '../mapData';
import { usePlaces } from '../places';
import { useViewState } from '../viewState';

const SORTS: { value: ListSort; label: string }[] = [
  { value: 'name', label: 'Name' },
  { value: 'newest', label: 'Newest on the map' },
  { value: 'longest', label: 'Longest' },
];

const Trails = () => {
  const all = useMapData().trails.features.map(({ properties, geometry }) => ({
    ...properties,
    miles: lengthMiles(geometry.coordinates),
  }));
  const points = usePlaces().sort((a, b) => a.name.localeCompare(b.name));
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<ListSort>('name');
  const { layers } = useViewState();
  const palette = resolveTrailStyle(layers.trailStyle).colors;
  const wanted = search.trim().toLowerCase();
  // What was driven is only known on the phone that drove it, so nothing is filtered by it here.
  const listed = listTrails(all, new Map(), 'all', sort);

  return (
    <Panel title="Trails">
      <label>
        Search
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
        />
      </label>
      <h3>Points of interest</h3>
      <ul className="list">
        {points
          .filter(({ name }) => name.toLowerCase().includes(wanted))
          .map((place) => (
            <li key={place.id}>
              <Link
                to="/places/$placeId"
                params={{ placeId: placeObstacleId(place.id) }}
              >
                <b>{place.name}</b>
                {place.unconfirmed ? (
                  <span className="muted">may not be there</span>
                ) : null}
              </Link>
            </li>
          ))}
      </ul>
      <h3>Trails</h3>
      <label>
        Sort by
        <select
          value={sort}
          onChange={(event) => {
            setSort(event.target.value as ListSort);
          }}
        >
          {SORTS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <ul className="list">
        {listed
          .filter(({ name }) => name.toLowerCase().includes(wanted))
          .map((trail) => (
            <li key={trail.id}>
              <Link to="/trails/$trailId" params={{ trailId: trail.id }}>
                <b>
                  <i
                    className="swatch"
                    style={{ background: trailColor(trail, palette) }}
                  />
                  {trail.name}
                </b>
                <span className="muted">
                  {[
                    ...trailWarnings(trail),
                    formatMiles(trail.miles),
                    directionLabels[trail.direction],
                    trail.difficulty,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </Link>
            </li>
          ))}
      </ul>
    </Panel>
  );
};

export const Route = createFileRoute('/trails/')({ component: Trails });
