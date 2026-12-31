import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { placeObstacleId } from '@romp/shared';
import { formatMiles, lengthMiles } from '@/model/geo';
import { directionLabels, trailColor, trailWarnings } from '@/model/trailFacts';
import { type ListSort, listTrails } from '@/model/trailList';
import { resolveTrailStyle } from '@/model/trailStyle';
import { useMapData } from '../mapData';
import { usePlaces } from '../places';
import { useViewState } from '../viewState';
import {
  LinkList,
  Muted,
  Panel,
  SelectField,
  Swatch,
  TextField,
} from '../components/ui';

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
      <TextField
        label="Search"
        type="search"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
        }}
      />
      <h3>Points of interest</h3>
      <LinkList>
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
                  <Muted as="span">may not be there</Muted>
                ) : null}
              </Link>
            </li>
          ))}
      </LinkList>
      <h3>Trails</h3>
      <SelectField
        label="Sort by"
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
      </SelectField>
      <LinkList>
        {listed
          .filter(({ name }) => name.toLowerCase().includes(wanted))
          .map((trail) => (
            <li key={trail.id}>
              <Link to="/trails/$trailId" params={{ trailId: trail.id }}>
                <b>
                  <Swatch color={trailColor(trail, palette)} />
                  {trail.name}
                </b>
                <Muted as="span">
                  {[
                    ...trailWarnings(trail),
                    formatMiles(trail.miles),
                    directionLabels[trail.direction],
                    trail.difficulty,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Muted>
              </Link>
            </li>
          ))}
      </LinkList>
    </Panel>
  );
};

export const Route = createFileRoute('/trails/')({ component: Trails });
