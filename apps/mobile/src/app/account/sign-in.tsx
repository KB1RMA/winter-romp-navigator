import { router } from 'expo-router';
import { Form } from '@/components/form';
import { CloseAccountButton } from '@/components/HeaderButtons';
import { SignInChoices } from '@/components/SignInChoices';

export default function SignInScreen() {
  return (
    <>
      <CloseAccountButton />
      <Form>
        <SignInChoices
          onSignedIn={() => {
            router.back();
          }}
        />
      </Form>
    </>
  );
}
