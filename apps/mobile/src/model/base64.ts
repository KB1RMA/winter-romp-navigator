/** Files reach a web page as base64 text, from the app and from the API. */
export const toBytes = (base64: string) => {
  const text = atob(base64);

  // Uint8Array.from would walk the text a character at a time: seconds for the photos on a phone.
  return new Uint8Array(text.length).map((_, index) => text.charCodeAt(index));
};
