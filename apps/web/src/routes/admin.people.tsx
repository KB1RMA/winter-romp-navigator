import { createFileRoute } from '@tanstack/react-router';
import { Attendees } from '../components/admin/Attendees';
import { Roles } from '../components/admin/Roles';
import { useAccount } from '../useAccount';

const People = () => {
  const permissions = useAccount().data?.permissions ?? [];

  return (
    <>
      {permissions.includes('roles') ? (
        <>
          <h2>Roles</h2>
          <Roles />
        </>
      ) : null}
      {permissions.includes('people') ? <Attendees /> : null}
    </>
  );
};

export const Route = createFileRoute('/admin/people')({ component: People });
