/** Files reach a web page as base64 text, from the app and from the API. */
export const toBytes = (base64: string) =>
  Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
