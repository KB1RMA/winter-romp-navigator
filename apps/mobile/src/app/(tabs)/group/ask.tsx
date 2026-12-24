import { groupActions } from '@/actions/groupActions';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ActionRow,
  Form,
  InfoRow,
  PrimaryButton,
  Section,
} from '@/components/form';
import { ProfileSection } from '@/components/ProfileSection';
import { askToReportGroup } from '@/components/reportGroup';
import { agreeToTerms } from '@/components/terms';
import { useAppState } from '@/hooks/useAppState';

/** The last step for a group found nearby. */
export default function AskScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name: string }>();
  const { profile } = useAppState();

  return (
    <Form>
      <Section title="Group">
        <InfoRow title={name} />
      </Section>
      <ProfileSection />
      <Section footer="Someone in the group sees your name and truck, and lets you in.">
        <PrimaryButton
          label="Ask to join"
          busyLabel="Asking…"
          disabled={!profile.name.trim()}
          onPress={async () => {
            if (!(await agreeToTerms())) return;
            await groupActions.askToJoin({ id, name });
            router.dismissTo('/group');
          }}
        />
      </Section>
      <Section>
        <ActionRow
          label="Report this group"
          danger
          onPress={() => {
            askToReportGroup({ id, name }, () => {
              router.dismissTo('/group');
            });
          }}
        />
      </Section>
    </Form>
  );
}
