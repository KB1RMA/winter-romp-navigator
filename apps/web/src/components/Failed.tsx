import { ApiError } from '../api';
import { Problem } from './ui';

const reload = () => {
  location.reload();
};

/** A file, chunk or the trail map did not load: no signal, the sign-in ran out, or a new deployment replaced it. */
export const Failed = ({ error }: { error: unknown }) =>
  // The server says why, such as that no map has been published.
  error instanceof ApiError ? (
    <div className="notice">
      <Problem error={error} onRetry={reload} />
    </div>
  ) : (
    <div className="notice" role="alert">
      <p>Something didn&apos;t load.</p>
      <button type="button" onClick={reload}>
        Reload
      </button>
    </div>
  );
