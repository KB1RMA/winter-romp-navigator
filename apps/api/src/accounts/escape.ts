const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** For HTML written by hand, such as emails. React does this for pages. */
export const escape = (value: string) =>
  value.replace(/[&<>"']/g, (character) => ENTITIES[character] ?? character);
