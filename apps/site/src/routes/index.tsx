import { EventLink } from '@romp/ui';
import { createFileRoute, getRouteApi } from '@tanstack/react-router';
import { SITE_URL } from '@romp/shared/site';
import { Clock } from '../components/Clock';
import { Video, type Recording } from '../components/Video';
import styles from '../home.module.css';
import appStore from '../media/app-store.svg';
import googlePlay from '../media/google-play.png';
import tabletLandscapePoster from '../media/tablet-landscape.jpg';
import tabletLandscape from '../media/tablet-landscape.mp4';
import tabletPortraitPoster from '../media/tablet-portrait.jpg';
import tabletPortrait from '../media/tablet-portrait.mp4';
import walkthroughPoster from '../media/walkthrough.jpg';
import walkthrough from '../media/walkthrough.mp4';
import { seo, SITE_NAME } from '../seo';

const root = getRouteApi('__root__');

const DESCRIPTION =
  'A companion app for the Winter Romp off-road event: its trail map with one-way directions, location sharing on the trails, and news from the organizers.';

const FEATURES: [title: string, text: string][] = [
  [
    'Works with no signal',
    'Trails, terrain and aerial photos come with the app, and open once you are approved.',
  ],
  [
    'Share your location',
    'Show where you are on the trails when you choose to, and see others who share with you. Every position shows how old it is.',
  ],
  [
    'Driving view',
    'The trail you are on, the next junction and one-way warnings, for a phone or tablet on the windshield.',
  ],
  [
    'See the hills',
    'Turn the map to 3D and look over the whole area or a single trail.',
  ],
  [
    'Trail reports',
    'Read what others say about a spot, with a note or a photo.',
  ],
  ['News', 'Announcements from the organizers.'],
];

const PHONE: Recording = {
  file: walkthrough,
  poster: walkthroughPoster,
  width: 600,
  height: 1392,
  label:
    "A walkthrough of the app on a phone with a sample map on aerial photos: the trail map with simulated groups, a 3D fly-around of the clearing, a trail's details and the driving view.",
};

/** Sideways first: that is how a tablet usually sits on a windshield. */
const TABLETS: (Recording & { caption: string })[] = [
  {
    file: tabletLandscape,
    poster: tabletLandscapePoster,
    width: 960,
    height: 810,
    caption: 'Sideways',
    label:
      'The app on a tablet held sideways, with a sample map on aerial photos: controls beside the map, a 3D fly-around of the clearing and the driving view.',
  },
  {
    file: tabletPortrait,
    poster: tabletPortraitPoster,
    width: 720,
    height: 1050,
    caption: 'Upright',
    label:
      'The app on a tablet held upright, with a sample map on aerial photos: the whole map, a 3D fly-around of the clearing and the driving view.',
  },
];

/**
 * Apple's and Google's own badges, greyed and not linked until the apps are listed. The sizes
 * make the two look alike: Google's picture has a margin around its badge.
 */
const STORES = [
  { file: appStore, name: 'App Store', width: 132, height: 44 },
  { file: googlePlay, name: 'Google Play', width: 171, height: 66 },
];

/** Tells search engines what this is. Nothing here may claim more than the page says. */
const ABOUT = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
    },
    {
      '@type': 'MobileApplication',
      name: SITE_NAME,
      description: DESCRIPTION,
      url: `${SITE_URL}/`,
      image: `${SITE_URL}/icon.png`,
      applicationCategory: 'NavigationApplication',
      operatingSystem: 'iOS, Android',
    },
  ],
};

const Stores = () => (
  <div className={styles.soon}>
    <p>
      <Clock />
      Coming soon
    </p>
    <div>
      {STORES.map(({ file, name, width, height }) => (
        <img
          key={name}
          src={file}
          alt={`${name}: coming soon`}
          width={width}
          height={height}
          fetchPriority="low"
        />
      ))}
    </div>
  </div>
);

const Hero = () => {
  const { account, map } = root.useLoaderData().links;

  return (
    <div className={styles.photo}>
      <div className={`wrap ${styles.hero}`}>
        <div>
          <p className={styles.event}>A companion app for the Winter Romp</p>
          <h1>Know the trail. See each other.</h1>
          <p>
            Made for the Winter Romp off-road event: its trail map with one-way
            directions, location sharing so you can see each other on the
            trails, and news from the organizers.
          </p>
          <div className={styles.actions}>
            <a className={styles.button} href={account}>
              Sign in or create an account
            </a>
            <a className={`${styles.button} ${styles.second}`} href={map}>
              Open the web map
            </a>
          </div>
          <Stores />
          <small>
            Only registered Winter Romp attendees are approved for access.
            Register for the event at <EventLink />.
          </small>
        </div>
        <figure>
          <Video {...PHONE} autoPlay />
        </figure>
      </div>
    </div>
  );
};

const Home = () => (
  <main>
    <Hero />
    <div className="wrap">
      <section className={styles.tablets}>
        <h2>On a tablet, sideways or upright</h2>
        <div>
          {TABLETS.map(({ caption, ...recording }) => (
            <figure key={caption}>
              <Video {...recording} />
              <figcaption>{caption}</figcaption>
            </figure>
          ))}
        </div>
      </section>
      <ul className={styles.features}>
        {FEATURES.map(([title, text]) => (
          <li key={title}>
            <h2>{title}</h2>
            <p>{text}</p>
          </li>
        ))}
      </ul>
    </div>
  </main>
);

export const Route = createFileRoute('/')({
  head: () => ({
    ...seo({
      path: '/',
      title: 'No Whining: a companion app for the Winter Romp',
      description: DESCRIPTION,
      wholeTitle: true,
    }),
    scripts: [{ type: 'application/ld+json', children: JSON.stringify(ABOUT) }],
  }),
  component: Home,
});
