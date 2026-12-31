import { ApiError } from '../api';
import { Button, Notice, PanelFrame, Problem, Stack } from './ui';

const reload = () => {
  location.reload();
};

/** A file, chunk or the trail map did not load: no signal, the sign-in ran out, or a new deployment replaced it. */
const Why = ({ error }: { error: unknown }) =>
  // The server says why, such as that no map has been published.
  error instanceof ApiError ? (
    <Problem error={error} onRetry={reload} />
  ) : (
    <Stack role="alert">
      <p>Something didn&apos;t load.</p>
      <Button onClick={reload}>Reload</Button>
    </Stack>
  );

/** In place of the map. */
export const MapFailed = ({ error }: { error: unknown }) => (
  <Notice as="div">
    <Why error={error} />
  </Notice>
);

/** In place of a view over the map, or of an organizer page. */
export const ViewFailed = ({ error }: { error: unknown }) => (
  <PanelFrame>
    <Why error={error} />
  </PanelFrame>
);
