/** What this browser remembers for the site. Private windows may refuse, and then it forgets. */

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Kept only until the page closes.
  }
};

export const eventCode = () => read('romp.eventCode') ?? '';

export const saveEventCode = (code: string) => {
  write('romp.eventCode', code);
};

let madeKey = '';

/** A random key this browser sends with what it reports, as each phone does. */
export const reporterKey = () => {
  const saved = read('romp.reporter') ?? madeKey;
  if (saved) return saved;
  madeKey = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  write('romp.reporter', madeKey);

  return madeKey;
};

/** A group joined in this browser. */
export type Joined = { code: string; token: string; owner: string };

export const joinedGroup = (): Joined | null => {
  try {
    return JSON.parse(read('romp.group') ?? 'null') as Joined | null;
  } catch {
    return null;
  }
};

export const saveJoinedGroup = (group: Joined | null) => {
  write('romp.group', group && JSON.stringify(group));
};
