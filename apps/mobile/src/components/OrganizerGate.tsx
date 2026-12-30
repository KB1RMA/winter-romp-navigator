import type { Permission } from '@romp/shared';
import type { ReactNode } from 'react';
import { useOrganizer } from '@/hooks/useOrganizer';
import { Form, Paragraph, Section } from './form';
import { CloseButton } from './CloseButton';

/** An organizer's screen, for accounts whose role permits it. The server checks this too. */
export const OrganizerGate = ({
  permission,
  children,
}: {
  permission: Permission;
  children: (token: string) => ReactNode;
}) => {
  const { token, can } = useOrganizer();

  return (
    <>
      <CloseButton />
      <Form>
        {token && can(permission) ? (
          children(token)
        ) : (
          <Section>
            <Paragraph muted>
              This is for accounts an administrator has given a role.
            </Paragraph>
          </Section>
        )}
      </Form>
    </>
  );
};
