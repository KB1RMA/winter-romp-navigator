import {
  CHROME_STYLES,
  EVENT_LINK,
  footer,
  header,
  type Links,
} from '../../../packages/shared/src/page.ts';
import {
  RADIUS,
  THEME_COLORS,
  THEME_CSS,
  TOUCH_TARGET,
} from '../../../packages/shared/src/theme.ts';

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

/**
 * The videos and posters are in public/media/, cached for a year. Each name ends in a hash of the
 * file, so a new recording gets a new address. A test says what to call it.
 */
type Video = {
  file: string;
  poster: string;
  width: number;
  height: number;
  label: string;
  /** Only for the video at the top. The rest load when asked, to spare mobile data. */
  autoplay?: boolean;
};

const video = ({ file, poster, width, height, label, autoplay }: Video) =>
  `<video controls ${autoplay ? 'autoplay preload="metadata"' : 'preload="none"'} muted loop playsinline poster="/media/${poster}" width="${width}" height="${height}" aria-label="${label}"><source src="/media/${file}" type="video/mp4"></video>`;

const PHONE: Video = {
  file: 'walkthrough.1790b77a.mp4',
  poster: 'walkthrough.4c1c5499.jpg',
  autoplay: true,
  width: 600,
  height: 1392,
  label:
    "A walkthrough of the app on a phone with a sample map on aerial photos: the trail map with simulated groups, a 3D fly-around of the clearing, a trail's details and the driving view.",
};

/** Sideways first: that is how a tablet usually sits on a windshield. */
const TABLETS: (Video & { caption: string })[] = [
  {
    file: 'tablet-landscape.480c2b4c.mp4',
    poster: 'tablet-landscape.f97b2e52.jpg',
    width: 960,
    height: 810,
    caption: 'Sideways',
    label:
      'The app on a tablet held sideways, with a sample map on aerial photos: controls beside the map, a 3D fly-around of the clearing and the driving view.',
  },
  {
    file: 'tablet-portrait.75d48859.mp4',
    poster: 'tablet-portrait.bb423d9c.jpg',
    width: 720,
    height: 1050,
    caption: 'Upright',
    label:
      'The app on a tablet held upright, with a sample map on aerial photos: the whole map, a 3D fly-around of the clearing and the driving view.',
  },
];

/** A drone photo of the event, behind the top of the page, shaded so the text stays readable. */
const PHOTO = {
  small: 'hero-1200.40597fa5.jpg',
  large: 'hero-2400.18736a0d.jpg',
};

const photo = (file: string, shade: string) =>
  `linear-gradient(${shade}), url("/media/${file}")`;

/**
 * Apple's and Google's own badges, greyed and not linked until the apps are listed. The sizes
 * make the two look alike: Google's picture has a margin around its badge.
 */
const STORES = [
  { file: 'app-store.a26fc5b3.svg', name: 'App Store', width: 132, height: 44 },
  {
    file: 'google-play.f72611e2.png',
    name: 'Google Play',
    width: 171,
    height: 66,
  },
];

const CLOCK =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

const STYLES = `
  body { font: 17px/1.5 var(--font); margin: 0; background: var(--paper); color: var(--text); }
  a { color: var(--accent); }
  .band { background: var(--forest); color: var(--onFill); }
  /* Upright phones: the photo sits behind the words and fades out, so it is not blown up to fill a tall band. */
  .photo { background-image: ${photo(PHOTO.small, 'rgb(0 0 0 / 0.6), rgb(0 0 0 / 0.45) 70%, var(--forest)')}; background-size: 100% 36rem, auto 36rem; background-position: top; background-repeat: no-repeat; }
  .photo h1, .photo p, .photo small { text-shadow: 0 1px 0.5rem rgb(0 0 0 / 0.6); }
  nav { display: flex; flex-wrap: wrap; align-items: center; column-gap: 0.75rem; padding-block: 0.5rem; }
  nav a { display: inline-flex; align-items: center; min-height: ${TOUCH_TARGET}px; color: inherit; text-decoration: none; }
  nav a.brand { margin-right: auto; gap: 0.6rem; font-weight: 800; }
  nav img { border-radius: ${RADIUS.control}px; }
  .hero { display: grid; gap: 2rem; padding-block: 1.5rem 3rem; justify-items: center; text-align: center; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.6rem); line-height: 1.08; margin: 0 0 1rem; text-wrap: balance; }
  .hero .event { margin-bottom: 0.5rem; text-wrap: balance; font-size: clamp(1.15rem, 2.5vw, 1.4rem); font-weight: 800; }
  .hero p { max-width: 30rem; margin: 0 auto 1.25rem; }
  a.button { display: inline-flex; align-items: center; justify-content: center; min-height: ${TOUCH_TARGET}px; padding: 0 1.75rem; border-radius: ${RADIUS.button}px; background: color-mix(in srgb, var(--orange) 92%, #000); color: #fff; font-weight: 700; text-decoration: none; }
  .soon { margin-top: 1.25rem; }
  .soon > div { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; column-gap: 0.25rem; }
  .soon img { filter: grayscale(1); opacity: 0.5; }
  .hero .soon p { display: flex; align-items: center; justify-content: center; gap: 0.4rem; margin: 0 0 0.25rem; font-weight: 700; }
  .actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.75rem; }
  a.button.second { background: rgb(0 0 0 / 0.35); box-shadow: inset 0 0 0 1px #fff; }
  .hero small { display: block; max-width: 30rem; margin-top: 0.75rem; }
  .hero small a { color: inherit; }
  figure { margin: 0; width: min(100%, 19rem, max(14rem, (100svh - 7rem) * 600 / 1392)); }
  video { display: block; width: 100%; height: auto; border-radius: ${RADIUS.control}px; border: 1px solid var(--line); box-shadow: 0 1.5rem 3rem rgb(0 0 0 / 0.25); background: #000; }
  .hero video { aspect-ratio: 600 / 1392; border-radius: 28px; border-color: rgb(255 255 255 / 0.25); box-shadow: 0 0.5rem 1rem rgb(0 0 0 / 0.45), 0 1.5rem 4rem 0.5rem rgb(0 0 0 / 0.6); }
  .tablets h2 { font-size: 1.6rem; text-align: center; margin-bottom: 1.25rem; }
  .tablets div { display: grid; gap: 1.5rem; align-items: start; }
  .tablets figure { width: auto; }
  figcaption { margin-top: 0.5rem; text-align: center; }
  .features { display: grid; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); gap: 1rem; padding: 0; margin-block: 2.5rem; list-style: none; }
  .features li { background: var(--card); border: 1px solid var(--line); border-radius: ${RADIUS.control}px; padding: 1.25rem; }
  h2 { font-size: 1.15rem; margin: 0 0 0.35rem; }
  .features p { margin: 0; }
  .tablets { margin-top: 2.5rem; }
  @media (min-width: 48rem) {
    .photo { background-image: ${photo(PHOTO.large, '90deg, rgb(0 0 0 / 0.7), rgb(0 0 0 / 0.5) 45%, rgb(0 0 0 / 0.1)')}; background-size: cover; background-position: center; }
    .hero { grid-template-columns: minmax(0, 1fr) 19rem; align-items: center; justify-items: start; text-align: left; gap: 3rem; }
    figure { justify-self: center; }
    .tablets div { grid-template-columns: 1.185fr 0.686fr; }
    .hero p { margin-inline: 0; }
    .actions, .soon > div, .hero .soon p { justify-content: flex-start; }
  }
  /* A phone held sideways: keep the sign-in button on the first screen. */
  @media (min-width: 48rem) and (max-height: 30rem) { .hero { align-items: start; } }
`;

export const home = (links: Links) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="A companion app for the Winter Romp off-road event.">
${THEME_COLORS.map(({ media, color }) => `<meta name="theme-color" media="${media}" content="${color}">`).join('')}
<title>No Whining: a companion app for the Winter Romp</title>
<link rel="icon" href="/icon.png">
<style>${THEME_CSS}${CHROME_STYLES}${STYLES}</style>
</head>
<body>
${header(links)}
<main>
<div class="band photo">
<div class="wrap hero">
<div>
<p class="event">A companion app for the Winter Romp</p>
<h1>Know the trail. See each other.</h1>
<p>Made for the Winter Romp off-road event: its trail map with one-way directions, location sharing so you can see each other on the trails, and news from the organizers.</p>
<div class="actions"><a class="button" href="${links.account}">Sign in or create an account</a><a class="button second" href="${links.map}">Open the web map</a></div>
<div class="soon">
<p>${CLOCK}Coming soon</p>
<div>${STORES.map(({ file, name, width, height }) => `<img src="/media/${file}" alt="${name}: coming soon" width="${width}" height="${height}">`).join('')}</div>
</div>
<small>Only registered Winter Romp attendees are approved for access. Register for the event at ${EVENT_LINK}.</small>
</div>
<figure>
${video(PHONE)}
</figure>
</div>
</div>
<div class="wrap">
<section class="tablets">
<h2>On a tablet, sideways or upright</h2>
<div>${TABLETS.map((tablet) => `<figure>${video(tablet)}<figcaption>${tablet.caption}</figcaption></figure>`).join('')}</div>
</section>
<ul class="features">${FEATURES.map(([title, text]) => `<li><h2>${title}</h2><p>${text}</p></li>`).join('')}</ul>
</div>
</main>
${footer(links)}
</body>
</html>`;
