// No 0/O, 1/I/L or U: codes get read aloud over the radio.
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_PATTERN = /^[2-9A-HJKMNP-TV-Z]{6}$/;

const hex = (bytes: Uint8Array) =>
  [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

export const randomToken = () =>
  hex(crypto.getRandomValues(new Uint8Array(32)));

export const randomCode = (): string => {
  const usable = 256 - (256 % CODE_ALPHABET.length);
  const letters = [...crypto.getRandomValues(new Uint8Array(24))]
    .filter((byte) => byte < usable)
    .map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]);

  return letters.length >= 6 ? letters.slice(0, 6).join('') : randomCode();
};

const digest = (value: string) =>
  crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));

export const hashToken = async (token: string) =>
  hex(new Uint8Array(await digest(token)));

/** Constant-time comparison: hashing first makes both sides the same length. */
export const secretsMatch = async (given: string, expected: string) => {
  const [a, b] = await Promise.all([digest(given), digest(expected)]);

  return expected.length > 0 && crypto.subtle.timingSafeEqual(a, b);
};
