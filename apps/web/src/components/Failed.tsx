import { ApiError } from '../api';
import { Problem } from './ui';

const reload = () => {
  location.reload();
};

/** A file, chunk or the trail map did not load: no signal, the sign-in ran out, or a new deployment replaced it. */
const Why = ({ error }: { error: unknown }) =>
  // The server says why, such as that no map has been published.
  error instanceof ApiError ? (
    <Problem error={error} onRetry={reload} />
  ) : (
    <div className="stack" role="alert">
      <p>Something didn&apos;t load.</p>
      <button type="button" onClick={reload}>
        Reload
      </button>
    </div>
  );

/** In place of the map. */
export const MapFailed = ({ error }: { error: unknown }) => (
  <div className="notice">
    <Why error={error} />
  </div>
);

/** In place of a view over the map, or of an organizer page. */
export const ViewFailed = ({ error }: { error: unknown }) => (
  <section className="panel">
    <Why error={error} />
  </section>
);
