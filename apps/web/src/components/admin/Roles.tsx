import type { RoleMember, Roles as Data } from '@romp/shared';
import { call } from '../../api';
import { useAction, useResource } from '../../useResource';
import { ConfirmButton, Failure, Problem, Waiting } from '../ui';

const Member = ({
  member,
  roleName,
  onChange,
}: {
  member: RoleMember;
  roleName: string;
  onChange: () => void;
}) => {
  const { busy, problem, run } = useAction();

  return (
    <li className="card">
      <h3>{member.email}</h3>
      <p className="muted">{roleName}</p>
      {member.id === null ? (
        <p className="muted">Named in the server&apos;s settings</p>
      ) : (
        <div className="row">
          <ConfirmButton
            label="Remove role"
            disabled={busy}
            onConfirm={() => {
              run(() =>
                call(
                  'DELETE',
                  `/admin/roles/members/${String(member.id)}`,
                ).then(onChange),
              );
            }}
          />
        </div>
      )}
      <Failure message={problem} />
    </li>
  );
};

export const Roles = () => {
  const { busy, problem, run } = useAction();
  const { data, error, reload } = useResource('admin-roles', () =>
    call<Data>('GET', '/admin/roles'),
  );
  if (!data)
    return error ? <Problem error={error} onRetry={reload} /> : <Waiting />;
  const nameOf = (id: string) =>
    data.roles.find((role) => role.id === id)?.name ?? id;

  return (
    <>
      <form
        className="stack card"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const fields = new FormData(form);
          const body = {
            email: fields.get('email'),
            role: fields.get('role'),
          };
          run(async () => {
            await call('POST', '/admin/roles/members', { body });
            form.reset();
            reload();
          });
        }}
      >
        <h3>Give someone a role</h3>
        <label>
          Their email address
          <input name="email" type="email" maxLength={254} required />
        </label>
        <label>
          Role
          <select name="role" defaultValue="moderator">
            {data.roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={busy}>
          Add
        </button>
        <p className="muted">
          It applies once they sign in with that address. Moderators handle
          groups, reports and news. Administrators also handle people and roles.
          Either role can open the map once members are let in.
        </p>
        <Failure message={problem} />
      </form>
      <ul className="cards">
        {data.members.map((member) => (
          <Member
            key={`${member.email}:${member.role}`}
            member={member}
            roleName={nameOf(member.role)}
            onChange={reload}
          />
        ))}
      </ul>
    </>
  );
};
