import { Link, useMatchRoute } from '@tanstack/react-router';
import { Icon } from './Icon';
import styles from './Tabs.module.css';

/** The app's tabs. Scout is left to the phone, which is what gets driven down a trail. */
export const Tabs = () => {
  const matches = useMatchRoute();
  const trails = Boolean(matches({ to: '/trails' }));
  const groups = Boolean(matches({ to: '/groups' }));
  const news = Boolean(matches({ to: '/news' }));
  const tabs = [
    {
      to: '/',
      label: 'Map',
      icon: 'map',
      on: !(trails || groups || news),
    },
    { to: '/trails', label: 'Trails', icon: 'list', on: trails },
    { to: '/groups', label: 'Group', icon: 'group', on: groups },
    { to: '/news', label: 'News', icon: 'news', on: news },
  ] as const;

  return (
    <nav className={styles.tabs}>
      {tabs.map(({ to, label, icon, on }) => (
        <Link
          key={to}
          to={to}
          // Only the tab chosen below is current: a trail's own page belongs to the map.
          activeOptions={{ exact: true }}
          aria-current={on ? 'page' : undefined}
        >
          <Icon name={icon} />
          {label}
        </Link>
      ))}
    </nav>
  );
};
