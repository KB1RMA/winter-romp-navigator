import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { formatMiles, lengthMiles } from '@/model/geo';
import { trails } from '@/model/trailMap';
import { Panel } from '../components/ui';

const ALL = trails.features
  .map(({ properties, geometry }) => ({
    ...properties,
    miles: lengthMiles(geometry.coordinates),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

const Trails = () => {
  const [search, setSearch] = useState('');
  const wanted = search.trim().toLowerCase();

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
      <ul className="list">
        {ALL.filter(({ name }) => name.toLowerCase().includes(wanted)).map(
          (trail) => (
            <li key={trail.id}>
              <Link to="/trails/$trailId" params={{ trailId: trail.id }}>
                <b>{trail.name}</b>
                <span className="muted">
                  {[
                    formatMiles(trail.miles),
                    trail.difficulty,
                    trail.frozenOnly ? 'only when frozen' : null,
                    trail.unconfirmed ? 'may not be open' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </Link>
            </li>
          ),
        )}
      </ul>
    </Panel>
  );
};

export const Route = createFileRoute('/trails/')({ component: Trails });
