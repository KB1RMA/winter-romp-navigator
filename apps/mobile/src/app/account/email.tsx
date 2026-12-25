import { accountActions } from '@/actions/accountActions';
import { router } from 'expo-router';
import { useState } from 'react';
import { EnterCode, EnterEmail } from '@/components/EmailCode';
import { Form } from '@/components/form';
import { useBackCloses } from '@/hooks/useBackCloses';

export default function EmailScreen() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  useBackCloses(sentTo !== null, () => {
    setSentTo(null);
  });

  return (
    <Form>
      {sentTo ? (
        <EnterCode
          email={sentTo}
          hint=" No code is sent to an address that already has its own account."
          label="Use this address"
          onSend={accountActions.sendChangeCode}
          onCode={async (code) => {
            await accountActions.changeEmail(sentTo, code);
            router.back();
          }}
          onBack={() => {
            setSentTo(null);
          }}
        />
      ) : (
        <EnterEmail
          footer="We'll send a code to the new address. Once you enter it, you sign in with that address, and it is matched with registrations."
          onSend={async (email) => {
            await accountActions.sendChangeCode(email);
            setSentTo(email);
          }}
        />
      )}
    </Form>
  );
}
