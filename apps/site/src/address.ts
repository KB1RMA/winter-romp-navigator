/** Each page has one address, without www: this gives it, or null where it was already used. */
export const properAddress = (address: string) => {
  const url = new URL(address);
  if (!url.hostname.startsWith('www.')) return null;
  url.hostname = url.hostname.slice('www.'.length);

  return url.href;
};
