import styles from './Icon.module.css';

/** The app's symbols, drawn here because a browser has neither SF Symbols nor Material Symbols. */
const paths = {
  area: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 9h6v6H9z',
  arrowUp: 'M12 20V4M5 11l7-7 7 7',
  close: 'M6 6l12 12M18 6L6 18',
  contours:
    'M3 7c4-3 6 3 9 1s5-3 9 0M3 13c4-3 6 3 9 1s5-3 9 0M3 19c4-3 6 3 9 1s5-3 9 0',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  flag: 'M5 21V4h13l-3 4.5 3 4.5H5',
  group:
    'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20c0-4 3-6 7-6s7 2 7 6M16 4.5a3.5 3.5 0 010 6.5M18 14.5c2.500.8 4 2.6 4 5.5',
  key: 'M8 19a4 4 0 100-8 4 4 0 000 8zM11 12l8-8M15 8l3 3',
  layers: 'M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5',
  locate: 'M12 18a6 6 0 100-12 6 6 0 000 12zM12 2v4M12 18v4M2 12h4M18 12h4',
  map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
  menu: 'M4 6h16M4 12h16M4 18h16',
  navigate: 'M12 3l7 17-7-4-7 4z',
  noEntry: 'M12 21a9 9 0 100-18 9 9 0 000 18zM7.500 12h9',
  north: 'M12 2l4 7H8zM8.500 21v-8l7 8v-8',
  news: 'M3 10v4h3l9 5V5l-9 5zM18 9c1.500 1.500 1.500 4.500 0 6M7 15v5h3v-4',
  person: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 20.500c0-4 3.500-6 8-6s8 2 8 6',
  photo: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9h.01',
  report: 'M12 4L2.500 20h19zM12 10v4M12 17h.01',
  request:
    'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20c0-4 3-6 7-6s7 2 7 6M19 7v6M16 10h6',
  terrain: 'M2 19l7-12 4 7 2-3 7 8z',
  trails: 'M6 19h9a3 3 0 000-6H9a3 3 0 010-6h9M6 19h.01M18 7h.01',
  truck:
    'M2 6h12v11H2zM14 10h4l4 4v3h-8zM6.500 20a2 2 0 100-4 2 2 0 000 4zM17.500 20a2 2 0 100-4 2 2 0 000 4z',
  water: 'M3 9c3-3 6 3 9 0s6 3 9 0M3 16c3-3 6 3 9 0s6 3 9 0',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
};

export type IconName = keyof typeof paths;

export const Icon = ({ name }: { name: IconName }) => (
  <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
    <path d={paths[name]} />
  </svg>
);
