import { useEffect, useState } from 'react';
import { fetchFile } from '../api';
import styles from './Photo.module.css';

/** A report's photo. Fetched by script, because it takes headers that a plain image cannot send. */
export const Photo = ({ path }: { path: string }) => {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let over = false;
    let made = '';
    fetchFile(path).then(
      (file) => {
        if (over) return;
        made = URL.createObjectURL(file);
        setUrl(made);
      },
      () => {
        // The words still show.
      },
    );

    return () => {
      over = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [path]);

  return url ? (
    <img className={styles.photo} src={url} alt="From this report" />
  ) : null;
};
