import type { RegisteredUser, Roles } from '@romp/shared';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { findUsers, roleName, standing, userName } from '@/model/people';
import { call } from '../../api';
import { useAccount } from '../../useAccount';
import { useAction, useResource } from '../../useResource';
import { ConfirmButton, Failure, Problem, Waiting } from '../ui';

/** More than this and it is quicker to type another letter than to scroll. */
const MOST_SHOWN = 50;

const User = ({
  user,
  roles,
  own,
  onChange,
}: {
  user: RegisteredUser;
  /** Empty for those who cannot change them. */
  roles: Roles['roles'];
  own: boolean;
  onChange: () => void;
}) => {
  const { busy, problem, run } = useAction();
  const { email } = user;

  return (
    <li className="card">
      <h3>{userName(user)}</h3>
      <p className="muted">
        {[user.name ? email : null, ...user.vehicles, standing(user)]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {user.status === 'approved' ? null : (
        <Link to="/organizer/requests" role="button">
          Answer their request
        </Link>
      )}
      {email ? (
        <div className="row">
          {roles.map(({ id }) => {
            const held = user.roles.find(({ role }) => role === id);
            const title = roleName(id).toLowerCase();

            if (!held)
              return (
                <ConfirmButton
                  key={id}
                  label={`Make ${title}`}
                  disabled={busy}
                  onConfirm={() => {
                    run(() =>
                      call('POST', '/admin/roles/members', {
                        body: { email, role: id },
                      }).then(onChange),
                    );
                  }}
                />
              );
            // The server's settings name some, and nobody removes their own.
            if (held.id === null || (own && id === 'admin')) return null;

            return (
              <ConfirmButton
                key={id}
                label={`Remove ${title} role`}
                disabled={busy}
                onConfirm={() => {
                  run(() =>
                    call(
                      'DELETE',
                      `/admin/roles/members/${String(held.id)}`,
                    ).then(onChange),
                  );
                }}
              />
            );
          })}
        </div>
      ) : null}
      <Failure message={problem} />
    </li>
  );
};

export const People = () => {
  const account = useAccount().data;
  const changesRoles = account?.permissions?.includes('roles') ?? false;
  const { data, error, reload } = useResource(
    changesRoles ? 'admin-users-and-roles' : 'admin-users',
    () =>
      Promise.all([
        call<RegisteredUser[]>('GET', '/admin/users'),
        changesRoles
          ? call<Roles>('GET', '/admin/roles').then(({ roles }) => roles)
          : Promise.resolve([]),
      ]),
  );
  const [search, setSearch] = useState('');
  if (!data)
    return error ? <Problem error={error} onRetry={reload} /> : <Waiting />;
  const [users, roles] = data;
  const found = findUsers(users, search);

  return (
    <>
      <h2>{`Accounts (${String(found.length)})`}</h2>
      <label>
        Search
        <input
          type="search"
          placeholder="Name, email, vehicle or role"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
        />
      </label>
      {found.length === 0 ? <p>No match.</p> : null}
      <ul className="cards">
        {found.slice(0, MOST_SHOWN).map((user) => (
          <User
            key={user.userId}
            user={user}
            roles={roles}
            own={user.email === account?.email}
            onChange={reload}
          />
        ))}
      </ul>
      {found.length > MOST_SHOWN ? (
        <p className="muted">{`Showing ${String(MOST_SHOWN)}. Type more to narrow it down.`}</p>
      ) : null}
    </>
  );
};
