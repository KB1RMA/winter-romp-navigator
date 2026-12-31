import { zodResolver } from '@hookform/resolvers/zod';
import {
  GiveRole,
  type Role,
  type RoleMember,
  type Roles as Data,
} from '@romp/shared';
import { useForm } from 'react-hook-form';
import { call } from '../../api';
import { useAction, useResource } from '../../useResource';
import {
  Button,
  Card,
  CardForm,
  Cards,
  ConfirmButton,
  Failure,
  Muted,
  Problem,
  Row,
  SelectField,
  TextField,
  Waiting,
} from '../ui';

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
    <Card>
      <h3>{member.email}</h3>
      <Muted>{roleName}</Muted>
      {member.id === null ? (
        <Muted>Named in the server&apos;s settings</Muted>
      ) : (
        <Row>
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
        </Row>
      )}
      <Failure message={problem} />
    </Card>
  );
};

const Give = ({ roles, onGiven }: { roles: Role[]; onGiven: () => void }) => {
  const { busy, problem, run } = useAction();
  const { register, handleSubmit, reset, formState } = useForm({
    resolver: zodResolver(GiveRole),
    defaultValues: { email: '', role: 'moderator' },
  });
  const { errors } = formState;

  const give = handleSubmit((body) => {
    run(async () => {
      await call('POST', '/admin/roles/members', { body });
      reset();
      onGiven();
    });
  });

  return (
    <CardForm
      onSubmit={(event) => {
        void give(event);
      }}
    >
      <h2>Give someone a role</h2>
      <TextField
        label="Their email address"
        error={errors.email?.message}
        type="email"
        maxLength={254}
        required
        {...register('email')}
      />
      <SelectField
        label="Role"
        error={errors.role?.message}
        {...register('role')}
      >
        {roles.map((role) => (
          <option key={role.id} value={role.id}>
            {role.name}
          </option>
        ))}
      </SelectField>
      <Button type="submit" disabled={busy}>
        Add
      </Button>
      <Muted>
        It applies once they sign in with that address. Moderators handle
        groups, reports and news. Administrators also handle people and roles.
        Either role can open the map once members are let in.
      </Muted>
      <Failure message={problem} />
    </CardForm>
  );
};

export const Roles = () => {
  const { data, error, reload } = useResource('admin-roles', () =>
    call<Data>('GET', '/admin/roles'),
  );
  if (!data)
    return error ? <Problem error={error} onRetry={reload} /> : <Waiting />;
  const nameOf = (id: string) =>
    data.roles.find((role) => role.id === id)?.name ?? id;

  return (
    <>
      <Give roles={data.roles} onGiven={reload} />
      <Cards>
        {data.members.map((member) => (
          <Member
            key={`${member.email}:${member.role}`}
            member={member}
            roleName={nameOf(member.role)}
            onChange={reload}
          />
        ))}
      </Cards>
    </>
  );
};
