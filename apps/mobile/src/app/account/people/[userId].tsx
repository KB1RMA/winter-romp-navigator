import type { RegisteredUser, Role } from '@romp/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { accountActions } from '@/actions/accountActions';
import {
  ActionRow,
  Form,
  InfoRow,
  Paragraph,
  Section,
} from '@/components/form';
import { showError } from '@/components/ui';
import { useAccount } from '@/hooks/useAccount';
import { useRoles, useUsers } from '@/hooks/useUsers';
import { roleName, standing, userName } from '@/model/people';

const confirm = (
  title: string,
  message: string,
  button: string,
  act: () => Promise<unknown>,
) => {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: button,
      onPress: () => {
        act().catch(showError);
      },
    },
  ]);
};

const POWERS: Record<string, string> = {
  moderator: 'They will be able to review groups and reports, and send news.',
  admin:
    "They will be able to do everything, including seeing everyone's email address and changing roles.",
};

const RoleRows = ({
  user,
  roles,
  onChange,
}: {
  user: RegisteredUser & { email: string };
  roles: Role[];
  onChange: () => Promise<void>;
}) => {
  const own = useAccount().account?.email === user.email;
  const name = userName(user);

  return (
    <Section
      title="Roles"
      {...(user.roles.some(({ id }) => id === null)
        ? { footer: "A role named in the server's settings cannot be removed." }
        : own
          ? {
              footer:
                'Another administrator has to remove your own administrator role.',
            }
          : {})}
    >
      {roles.map(({ id }) => {
        const held = user.roles.find(({ role }) => role === id);
        const title = roleName(id).toLowerCase();

        if (!held)
          return (
            <ActionRow
              key={id}
              label={`Make ${title}`}
              onPress={() => {
                confirm(
                  `Make ${name} ${id === 'admin' ? 'an' : 'a'} ${title}?`,
                  POWERS[id] ?? '',
                  'Confirm',
                  () => accountActions.giveRole(user.email, id).then(onChange),
                );
              }}
            />
          );
        const memberId = held.id;
        if (memberId === null || (own && id === 'admin'))
          return <InfoRow key={id} title={roleName(id)} />;

        return (
          <ActionRow
            key={id}
            label={`Remove ${title} role`}
            danger
            onPress={() => {
              confirm(`Remove ${name}'s ${title} role?`, '', 'Remove', () =>
                accountActions.removeRole(memberId).then(onChange),
              );
            }}
          />
        );
      })}
    </Section>
  );
};

export default function PersonScreen() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const users = useUsers();
  const roles = useRoles();
  // A change is read back before the screen shows it, so it never shows a guess.
  const [changed, setChanged] = useState<RegisteredUser[] | null>(null);
  const data = changed ?? users.data;
  const user = data?.find((candidate) => candidate.userId === userId);

  const reload = async () => {
    setChanged(await accountActions.users());
  };

  if (!user)
    return (
      <Form>
        <Section>
          <Paragraph muted>
            {users.problem ?? (data ? 'This account is gone.' : 'Loading…')}
          </Paragraph>
        </Section>
      </Form>
    );
  const { email, vehicles, status } = user;

  return (
    <Form>
      <Section>
        <InfoRow
          title={userName(user)}
          {...(user.name ? { detail: email ?? 'No email address' } : {})}
        />
        <InfoRow title="Status" value={standing(user)} />
        {vehicles.map((vehicle) => (
          <InfoRow key={vehicle} title="Vehicle" value={vehicle} />
        ))}
      </Section>
      {status === 'approved' ? null : (
        <Section>
          <ActionRow
            label="Answer their request to join"
            opens
            onPress={() => {
              router.push({
                pathname: '/account/requests/[userId]',
                params: { userId },
              });
            }}
          />
        </Section>
      )}
      {email ? (
        roles.data ? (
          <RoleRows
            user={{ ...user, email }}
            roles={roles.data.roles}
            onChange={reload}
          />
        ) : roles.problem ? (
          <Section title="Roles">
            <Paragraph muted>{roles.problem}</Paragraph>
          </Section>
        ) : null
      ) : (
        <Section title="Roles">
          <Paragraph muted>
            A role needs an email address, and this account has none.
          </Paragraph>
        </Section>
      )}
    </Form>
  );
}
