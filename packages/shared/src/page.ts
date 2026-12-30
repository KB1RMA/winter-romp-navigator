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

const STYLES = `
  body { font: 17px/1.5 var(--font); margin: 0; background: var(--paper); color: var(--text); overflow-wrap: anywhere; }
  header { background: var(--forest); color: var(--onFill); }
  header div, main { max-width: 40rem; margin: 0 auto; padding-inline: 1.25rem; }
  header div { padding-block: 0.5rem; }
  header b { display: block; padding-top: 0.5rem; font-size: 1.25rem; }
  nav { display: flex; flex-wrap: wrap; column-gap: 1.25rem; }
  nav a { display: inline-flex; align-items: center; min-height: ${TOUCH_TARGET}px; color: inherit; }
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
export const page = (
  title: string,
  body: string,
  /** The account page is on the API, so other sites give its full address. */
  account = '/account',
  /** For a site that serves a picture of its own: the API has none. */
  icon?: string,
) => {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${THEME_COLORS.map(({ media, color }) => `<meta name="theme-color" media="${media}" content="${color}">`).join('')}
<title>${title} - No Whining</title>
${icon ? `<link rel="icon" href="${icon}">\n` : ''}<style>${THEME_CSS}${STYLES}</style>
</head>
<body>
<header><div><b>No Whining</b><nav><a href="/privacy">Privacy</a> <a href="/terms">Terms</a> <a href="/support">Support</a> <a href="${account}">Account</a></nav></div></header>
<main>
<h1>${title}</h1>
${body}
</main>
</body>
</html>`;
};
