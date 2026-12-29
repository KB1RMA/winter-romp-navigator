import {
  RADIUS,
  THEME_COLORS,
  THEME_CSS,
  TOUCH_TARGET,
} from '../../../packages/shared/src/theme.ts';

/** The video and pictures are in public/, which Cloudflare serves ahead of the Worker. */
const FEATURES: [title: string, text: string][] = [
  [
    'Works with no signal',
    'Trails, terrain and aerial photos are stored on your device once you have been let in.',
  ],
  [
    'Find your group',
    'Share where you are when you choose to. Every position shows how old it is.',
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

type Video = { name: string; width: number; height: number; label: string };

const video = ({ name, width, height, label }: Video) =>
  `<video controls autoplay muted loop playsinline preload="metadata" poster="/${name}.jpg" width="${width}" height="${height}" aria-label="${label}"><source src="/${name}.mp4" type="video/mp4"></video>`;

const PHONE: Video = {
  name: 'walkthrough',
  width: 600,
  height: 1392,
  label:
    "A walkthrough of the app on a phone with a sample map: the trail map with simulated groups, the 3D view, a trail's details and the driving view.",
};

/** Sideways first: that is how a tablet usually sits on a windshield. */
const TABLETS: (Video & { caption: string })[] = [
  {
    name: 'tablet-landscape',
    width: 960,
    height: 810,
    caption: 'Sideways',
    label:
      'The app on a tablet held sideways, with a sample map: controls beside the map, the 3D view and the driving view.',
  },
  {
    name: 'tablet-portrait',
    width: 720,
    height: 1050,
    caption: 'Upright',
    label:
      'The app on a tablet held upright, with a sample map: the whole map, the 3D view and the driving view.',
  },
];

const STYLES = `
  body { font: 17px/1.5 var(--font); margin: 0; background: var(--paper); color: var(--text); }
  a { color: var(--accent); }
  .wrap { max-width: 64rem; margin: 0 auto; padding-inline: 1.25rem; }
  .band { background: var(--forest); color: var(--onFill); }
  nav { display: flex; flex-wrap: wrap; align-items: center; column-gap: 1.25rem; padding-block: 0.5rem; }
  nav a { display: inline-flex; align-items: center; min-height: ${TOUCH_TARGET}px; color: inherit; text-decoration: none; }
  nav a.brand { margin-right: auto; gap: 0.6rem; font-weight: 800; }
  nav img { border-radius: ${RADIUS.control}px; }
  .hero { display: grid; gap: 2rem; padding-block: 1.5rem 3rem; justify-items: center; text-align: center; }
  h1 { font-size: clamp(2.2rem, 6vw, 3.6rem); line-height: 1.08; margin: 0 0 1rem; text-wrap: balance; }
  .hero p { max-width: 30rem; margin: 0 auto 1.25rem; }
  a.button { display: inline-flex; align-items: center; justify-content: center; min-height: ${TOUCH_TARGET}px; padding: 0 1.75rem; border-radius: ${RADIUS.button}px; background: var(--orange); color: #fff; font-weight: 700; text-decoration: none; }
  .hero small { display: block; margin-top: 0.75rem; opacity: 0.85; }
  figure { margin: 0; width: min(100%, 19rem, max(14rem, (100svh - 7rem) * 600 / 1392)); }
  video { display: block; width: 100%; height: auto; border-radius: ${RADIUS.control}px; border: 1px solid var(--line); box-shadow: 0 1.5rem 3rem rgb(0 0 0 / 0.25); background: #000; }
  .hero video { aspect-ratio: 600 / 1392; border-radius: 28px; border-color: rgb(255 255 255 / 0.25); }
  .tablets h2 { font-size: 1.6rem; text-align: center; margin-bottom: 1.25rem; }
  .tablets div { display: grid; gap: 1.5rem; align-items: start; }
  .tablets figure { width: auto; }
  figcaption { margin-top: 0.5rem; text-align: center; }
  .features { display: grid; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); gap: 1rem; padding: 0; margin-block: 2.5rem; list-style: none; }
  .features li { background: var(--card); border: 1px solid var(--line); border-radius: ${RADIUS.control}px; padding: 1.25rem; }
  h2 { font-size: 1.15rem; margin: 0 0 0.35rem; }
  .features p { margin: 0; }
  .tablets { margin-top: 2.5rem; }
  footer { padding-block: 0 2.5rem; }
  @media (min-width: 48rem) {
    .hero { grid-template-columns: minmax(0, 1fr) 19rem; align-items: center; justify-items: start; text-align: left; gap: 3rem; }
    figure { justify-self: center; }
    .tablets div { grid-template-columns: 1.185fr 0.686fr; }
    .hero p { margin-inline: 0; }
  }
`;

export const home = (account: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="A trail map app for the Winter Romp off-road event.">
${THEME_COLORS.map(({ media, color }) => `<meta name="theme-color" media="${media}" content="${color}">`).join('')}
<title>No Whining</title>
<link rel="icon" href="/icon.png">
<style>${THEME_CSS}${STYLES}</style>
</head>
<body>
<div class="band">
<header class="wrap"><nav><a class="brand" href="/"><img src="/icon.png" alt="" width="32" height="32">No Whining</a><a href="/support">Support</a><a href="${account}">Account</a></nav></header>
<div class="wrap hero">
<div>
<h1>Know the trail. Find your group.</h1>
<p>A trail map app for the Winter Romp off-road event, with one-way directions, your group and news from the organizers.</p>
<a class="button" href="${account}">Sign in or create an account</a>
<small>For people the organizers have let in.</small>
</div>
<figure>
${video(PHONE)}
</figure>
</div>
</div>
<main class="wrap">
<section class="tablets">
<h2>On a tablet, sideways or upright</h2>
<div>${TABLETS.map((tablet) => `<figure>${video(tablet)}<figcaption>${tablet.caption}</figcaption></figure>`).join('')}</div>
</section>
<ul class="features">${FEATURES.map(([title, text]) => `<li><h2>${title}</h2><p>${text}</p></li>`).join('')}</ul>
</main>
<footer class="wrap"><nav><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/support">Support</a></nav></footer>
</body>
</html>`;
