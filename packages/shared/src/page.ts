import release from '../../../.release-please-manifest.json' with { type: 'json' };
import { RADIUS, THEME_COLORS, THEME_CSS, TOUCH_TARGET } from './theme.ts';

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const escape = (value: string) =>
  value.replace(/[&<>"']/g, (character) => ENTITIES[character] ?? character);

export const list = (items: string[]) =>
  `<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;

export const SITE_URL = 'https://nowhining.me';

const REPOSITORY = 'https://github.com/KB1RMA/winter-romp-navigator';

/** Where people register for the event, which is what gets them approved. */
export const EVENT_LINK = '<a href="https://winterromp.me">winterromp.me</a>';

export type Links = {
  /** The website, for other hosts. Left out on the website itself. */
  site?: string;
  /** The account page is on the API, so other hosts give its full address. */
  account?: string;
  /** The map in a browser, where it is open to people who are let in. */
  map?: string | undefined;
  /** The commit this Worker was deployed from, where the deploy said. */
  commit?: string | undefined;
};

/** The header and footer every page shares: put `CHROME_STYLES` in the page too. */
export const header = ({ site = '', account = '/account', map }: Links) =>
  `<header class="bar"><nav class="wrap"><a class="brand" href="${site}/"><img src="${site}/icon.png" alt="" width="32" height="32">No Whining</a>${map ? `<a href="${map}">Web map</a>` : ''}<a href="${site}/support">Support</a><a href="${account}">Account</a></nav></header>`;

/** Which build is running: the services' version, and its commit where known. */
const buildLabel = (commit = '') => {
  const version = `Version ${release['.']}`;

  return /^[0-9a-f]{7,40}$/.test(commit)
    ? `<a href="${REPOSITORY}/commit/${commit}">${version} (${commit.slice(0, 7)})</a>`
    : version;
};

/** Built for each request, so the year is always the current one. */
export const footer = ({ site = '', commit }: Links) =>
  `<footer class="foot"><div class="wrap"><nav><a href="${site}/privacy">Privacy</a><a href="${site}/terms">Terms</a><a href="${site}/support">Support</a><a href="${REPOSITORY}">GitHub</a></nav><p>© ${String(new Date().getUTCFullYear())} No Whining · ${buildLabel(commit)}</p></div></footer>`;

export const CHROME_STYLES = `
  .wrap { max-width: 64rem; margin: 0 auto; padding-inline: 1.25rem; }
  .bar { background: var(--forest); color: var(--onFill); }
  nav { display: flex; flex-wrap: wrap; align-items: center; column-gap: 0.75rem; padding-block: 0.5rem; }
  nav a { display: inline-flex; align-items: center; min-height: ${TOUCH_TARGET}px; }
  .bar a { color: inherit; text-decoration: none; }
  .bar a.brand { margin-right: auto; gap: 0.6rem; font-weight: 800; }
  .bar img { border-radius: ${RADIUS.control}px; }
  /* A band across the bottom, also on pages shorter than the window. */
  body { display: flex; flex-direction: column; min-height: 100vh; min-height: 100svh; }
  main { box-sizing: border-box; width: 100%; }
  .foot { margin-top: auto; padding-block: 0.75rem 1.5rem; background: var(--forest); color: var(--onFill); }
  .foot a { color: inherit; }
  .foot p { margin: 0; font-size: 0.9rem; }
  .foot p a { display: inline-flex; align-items: center; min-height: ${TOUCH_TARGET}px; }
  /* Phones: keep the header on one line. */
  @media (max-width: 26rem) { .bar .wrap { padding-inline: 0.75rem; column-gap: 0.6rem; font-size: 0.95rem; } .bar a.brand { gap: 0.4rem; } }
  @media (max-width: 22.5rem) { .bar .wrap { padding-inline: 0.5rem; column-gap: 0.35rem; font-size: 0.875rem; } .bar img { width: 28px; height: 28px; } }
`;

const STYLES = `
  body { font: 17px/1.5 var(--font); margin: 0; background: var(--paper); color: var(--text); overflow-wrap: anywhere; }
  main { max-width: 40rem; margin: 0 auto; padding-inline: 1.25rem; }
  main { padding-block: 1.25rem 3rem; }
  h1 { font-size: 1.6rem; margin-top: 0; }
  h2 { font-size: 1.15rem; margin-top: 1.75rem; }
  a { color: var(--accent); }
  form { margin: 0.75rem 0; }
  label { display: block; margin-bottom: 0.25rem; }
  a.button { display: flex; align-items: center; justify-content: center; text-decoration: none; }
  input, select, textarea, button, a.button { box-sizing: border-box; width: 100%; max-width: 22rem; min-height: ${TOUCH_TARGET}px; padding: 0 1rem; font: inherit; color: inherit; background: var(--card); border: 1px solid var(--line); border-radius: ${RADIUS.control}px; }
  input + label, select + label { margin-top: 0.75rem; }
  textarea { padding-block: 0.75rem; }
  fieldset { margin: 1rem 0; padding: 0; border: 0; }
  legend { padding: 0; font-weight: 700; }
  summary { min-height: ${TOUCH_TARGET}px; align-content: center; cursor: pointer; color: var(--accent); }
  .hint { margin: 0.25rem 0 0.75rem; font-size: 0.9rem; }
  input[type=checkbox] { width: 24px; min-height: 24px; vertical-align: middle; accent-color: var(--forest); }
  label.check { padding: 0.75rem 0; }
  button, a.button { margin-top: 0.5rem; background: var(--forest); border-color: var(--forest); color: var(--onFill); border-radius: ${RADIUS.button}px; font-weight: 700; cursor: pointer; }
  button.quiet { background: var(--card); border-color: var(--line); color: var(--accent); }
  button.apple, a.button.apple { background: #000; border-color: #000; color: #fff; }
  button.google, a.button.google { background: #fff; border-color: #747775; color: #1f1f1f; }
  button.facebook, a.button.facebook { background: #1877f2; border-color: #1877f2; color: #fff; }
  button.danger { background: var(--danger); border-color: var(--danger); color: var(--onFill); }
  [role=alert] { padding: 0.75rem 1rem; border: 1px solid var(--danger); border-radius: ${RADIUS.control}px; color: var(--dangerText); }
  @media (prefers-color-scheme: dark) { button.apple, a.button.apple { background: #fff; border-color: #fff; color: #000; } }
`;

/** Plain HTML with no scripts, for anything people open in a browser. */
export const page = (title: string, body: string, links: Links = {}) => {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${THEME_COLORS.map(({ media, color }) => `<meta name="theme-color" media="${media}" content="${color}">`).join('')}
<title>${title} - No Whining</title>
<link rel="icon" href="${links.site ?? ''}/icon.png">
<style>${THEME_CSS}${CHROME_STYLES}${STYLES}</style>
</head>
<body>
${header(links)}
<main>
<h1>${title}</h1>
${body}
</main>
${footer(links)}
</body>
</html>`;
};
