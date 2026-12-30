import { router } from 'expo-router';
import { Form } from '@/components/form';
import { ProfileForm } from '@/components/ProfileForm';
import { SignInSection } from '@/components/SignInSection';
import { useAccount } from '@/hooks/useAccount';

export default function AskScreen() {
  const { account, signedIn } = useAccount();

  return (
    <Form>
      {account && signedIn ? (
        <ProfileForm
          account={account}
          onSent={() => {
            router.back();
          }}
        />
      ) : (
        <SignInSection />
      )}
    </Form>
  );
}
