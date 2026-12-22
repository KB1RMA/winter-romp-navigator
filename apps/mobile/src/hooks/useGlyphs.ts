import { useEffect, useState } from 'react';
import { installGlyphs } from '@/services/glyphs';

/** Undefined while preparing. Null if it failed, in which case the map goes without labels. */
export const useGlyphs = () => {
  const [url, setUrl] = useState<string | null>();
  useEffect(() => {
    installGlyphs()
      .then(setUrl)
      .catch((error: unknown) => {
        console.warn('Map labels unavailable', error);
        setUrl(null);
      });
  }, []);

  return url;
};
