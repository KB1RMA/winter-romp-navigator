import type { RegisteredUser } from '@romp/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { CloseButton } from '@/components/CloseButton';
import {
  ActionRow,
  Form,
  Paragraph,
  Section,
  TextRow,
} from '@/components/form';
import { useUsers } from '@/hooks/useUsers';
import { findUsers, standing, userName } from '@/model/people';

/** More than this and it is quicker to type another letter than to scroll. */
const MOST_SHOWN = 30;

const UserRow = (user: RegisteredUser) => (
  <ActionRow
    label={userName(user)}
    detail={[standing(user), user.name ? user.email : null]
      .filter(Boolean)
      .join(' · ')}
    opens
    compact
    onPress={() => {
      router.push({
        pathname: '/organizer/people/[userId]',
        params: { userId: user.userId },
      });
    }}
  />
);

export default function PeopleScreen() {
  const { data, problem } = useUsers();
  const [typed, setTyped] = useState('');
  const found = findUsers(data ?? [], typed);

  return (
    <>
      <CloseButton />
      <Form>
        <Section>
          <TextRow
            label="Search"
            placeholder="Name, email or vehicle"
            onChangeText={setTyped}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </Section>
        <Section
          title={data ? `Accounts (${found.length})` : 'Accounts'}
          {...(problem
            ? { footer: problem }
            : found.length > MOST_SHOWN
              ? {
                  footer: `Showing ${MOST_SHOWN}. Type more to narrow it down.`,
                }
              : {})}
        >
          {found.length === 0 ? (
            <Paragraph muted>
              {data ? 'No match.' : problem ? 'Not loaded.' : 'Loading…'}
            </Paragraph>
          ) : (
            found
              .slice(0, MOST_SHOWN)
              .map((user) => <UserRow key={user.userId} {...user} />)
          )}
        </Section>
      </Form>
    </>
  );
}
