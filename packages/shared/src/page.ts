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

/** Plain HTML with no scripts, for anything people open in a browser. */
export const page = (
  title: string,
  body: string,
  /** The account page is on the API, so other sites give its full address. */
  account = '/account',
) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title === 'No Whining' ? title : `${title} - No Whining`}</title>
<style>
  :root { color-scheme: light dark; }
  body { font: 17px/1.5 system-ui, sans-serif; max-width: 40rem; margin: 0 auto; padding: 1rem 1.25rem 3rem; overflow-wrap: anywhere; }
  h1 { font-size: 1.6rem; }
  h2 { font-size: 1.15rem; margin-top: 1.75rem; }
  form { margin: 0.75rem 0; }
  label { display: block; margin-bottom: 0.25rem; }
  a.button { display: flex; align-items: center; justify-content: center; text-decoration: none; }
  input, button, a.button { box-sizing: border-box; width: 100%; max-width: 22rem; min-height: 48px; padding: 0 1rem; font: inherit; border: 1px solid #747775; border-radius: 8px; }
  input[type=checkbox] { width: 24px; min-height: 24px; vertical-align: middle; }
  label.check { padding: 0.75rem 0; }
  button, a.button { margin-top: 0.5rem; background: #1f3d2b; color: #fff; font-weight: 600; cursor: pointer; }
  button.quiet { background: none; color: inherit; }
  button.apple, a.button.apple { background: #000; color: #fff; }
  button.google, a.button.google { background: #fff; color: #1f1f1f; }
  button.facebook, a.button.facebook { background: #1877f2; color: #fff; border-color: #1877f2; }
  button.danger { background: #b3261e; border-color: #b3261e; }
  [role=alert] { padding: 0.75rem 1rem; border: 1px solid #b3261e; border-radius: 8px; }
  nav a { display: inline-block; padding: 0.75rem 1rem 0.75rem 0; }
</style>
</head>
<body>
<nav><a href="/privacy">Privacy</a> <a href="/terms">Terms</a> <a href="/support">Support</a> <a href="${account}">Account</a></nav>
<h1>${title}</h1>
${body}
</body>
</html>`;
