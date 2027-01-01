import { useEffect } from 'react';
import { describePlace } from '@/model/driveText';
import { useMapData } from '../mapData';
import { useDrive } from '../useDrive';
import { useViewState } from '../viewState';
import styles from './MyLocation.module.css';
import { Notice } from './ui';

/** Puts this device on the map for as long as it is here, and says so when its position is not good. */
export const MyLocation = () => {
  const { network } = useMapData();
  const { fix, course, where, current, problem, away } = useDrive();
  const { locating, showMe, foundMe } = useViewState();
  const lon = fix?.lon;
  const lat = fix?.lat;

  useEffect(() => {
    if (lon === undefined || lat === undefined) return;
    showMe({ lon, lat, course, current });
  }, [showMe, lon, lat, course, current]);

  useEffect(
    () => () => {
      showMe(null);
    },
    [showMe],
  );

  // The map goes there once. After that it stays where it is put.
  useEffect(() => {
    if (locating !== 'finding' || !current || away) return;
    if (lon === undefined || lat === undefined) return;
    foundMe([lon, lat]);
  }, [locating, current, away, foundMe, lon, lat]);

  const place = describePlace(network, where);
  const title =
    problem !== null && !fix
      ? 'No location'
      : !current
        ? place.title
        : away
          ? 'Not at the event'
          : null;

  if (title === null) return null;
  const details = [
    current ? 'You are too far from the trails to show here.' : place.detail,
    // Phones offer browsers an approximate location, which never gets better.
    where.status === 'unsure'
      ? 'If this stays, allow precise location for your browser.'
      : null,
    problem,
  ].filter((detail) => detail !== null);

  return (
    <Notice as="div">
      {/* Only the title is announced: the age under it changes every second. */}
      <b role="status">{title}</b>
      {details.map((detail) => (
        <div key={detail} className={styles.detail}>
          {detail}
        </div>
      ))}
    </Notice>
  );
};
