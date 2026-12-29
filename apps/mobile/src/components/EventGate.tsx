import type { ReactNode } from 'react';
import { useAccount } from '@/hooks/useAccount';
import { ApprovalSection } from './ApprovalSection';
import { Form } from './form';
import { SignInSection } from './SignInSection';

/** Group and event features are for people who have signed in and been let in. */
export const EventGate = ({ children }: { children: ReactNode }) => {
  const { signedIn, allowed } = useAccount();
  if (allowed) return children;

  return <Form>{signedIn ? <ApprovalSection /> : <SignInSection />}</Form>;
};
