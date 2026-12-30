import { createFileRoute } from '@tanstack/react-router';
import { FlaggedGroups } from '../components/organizer/Groups';
import { Reports } from '../components/organizer/Reports';

/** `?show=all` lists every report, not only those someone flagged. */
type Search = { show?: 'all' };

const Flagged = () => {
  const { show } = Route.useSearch();

  return (
    <>
      <h2>Reports</h2>
      <Reports flaggedOnly={show !== 'all'} />
      <h2>Groups</h2>
      <FlaggedGroups />
    </>
  );
};

export const Route = createFileRoute('/organizer/flagged')({
  validateSearch: ({ show }: Record<string, unknown>): Search =>
    show === 'all' ? { show } : {},
  component: Flagged,
});
