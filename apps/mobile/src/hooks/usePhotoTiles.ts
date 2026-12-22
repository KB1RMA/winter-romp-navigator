import { useEffect, useState } from 'react';
import { photoTilesUrl } from '@/services/photoTiles';

/** Undefined while preparing. Null if it failed, in which case the map keeps the less sharp picture of that year. */
export const usePhotoTiles = () => {
  const [url, setUrl] = useState<string | null>();
  useEffect(() => {
    photoTilesUrl()
      .then(setUrl)
      .catch((error: unknown) => {
        console.warn('Sharp photo unavailable', error);
        setUrl(null);
      });
  }, []);

  return url;
};
