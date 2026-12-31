import { useMapData } from '@/hooks/useMapData';
import { zodResolver } from '@hookform/resolvers/zod';
import { ReportDetailsForm } from '@romp/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useForm } from 'react-hook-form';
import { Alert } from 'react-native';
import { reportActions } from '@/actions/reportActions';
import {
  ActionRow,
  Form,
  InfoRow,
  Paragraph,
  PrimaryButton,
  Section,
} from '@/components/form';
import { refuse, TextField } from '@/components/formFields';
import { ReportPhoto } from '@/components/ReportPhoto';
import { agreeToTerms } from '@/components/terms';
import { useNow } from '@/hooks/useNow';
import { useReports } from '@/hooks/useReports';
import { obstacleName, reportedId } from '@/model/obstacles';
import { describeReport, type OwnReport } from '@/model/reports';

const Editor = ({ own }: { own: OwnReport }) => {
  const { id, report, photo, problem, sent } = own;
  const now = useNow();
  const { find, photoUri, photosWork, canSend } = useReports();
  const { network } = useMapData();
  const obstacle = find(own.obstacleId ?? reportedId(report.obstacle));
  const savedName = 'placeId' in report.obstacle ? null : report.obstacle.name;
  const { control, handleSubmit } = useForm({
    resolver: zodResolver(ReportDetailsForm),
    defaultValues: { note: report.note, name: savedName ?? '' },
  });
  const uri = photoUri(id);
  // Someone else may have named it first, and then it keeps that name.
  const canName = savedName !== null && (!obstacle?.name || savedName !== '');
  const saved = 'Saved on this device.';

  return (
    <Form>
      <Section
        footer={
          problem ??
          (sent && photo !== 'waiting'
            ? 'Sent. Other people can see it.'
            : canSend
              ? `${saved} It is sent when there is signal.`
              : `${saved} To send it, sign in and wait to be approved.`)
        }
      >
        <InfoRow
          title={obstacle ? obstacleName(network, obstacle) : 'Your report'}
          detail={describeReport({ ...report, confirmedAt: null }, now)}
        />
      </Section>
      {photosWork || uri ? (
        <Section
          title="Photo"
          footer="Try to keep faces and license plates out of it. Its location and other hidden details are removed."
        >
          {uri ? <ReportPhoto uri={uri} /> : null}
          {photo === 'none' ? (
            <>
              <ActionRow
                label="Take a photo"
                busyLabel="Preparing the photo…"
                onPress={async () => {
                  if (await agreeToTerms()) await reportActions.takePhoto(id);
                }}
              />
              <ActionRow
                label="Choose a photo"
                busyLabel="Preparing the photo…"
                onPress={async () => {
                  if (await agreeToTerms()) await reportActions.choosePhoto(id);
                }}
              />
            </>
          ) : null}
        </Section>
      ) : null}
      <Section title="Details, if you like">
        {canName ? (
          <TextField
            control={control}
            name="name"
            label="Name"
            placeholder="What people call this spot"
            maxLength={60}
          />
        ) : null}
        <TextField
          control={control}
          name="note"
          label="What is it like?"
          maxLength={300}
          multiline
        />
      </Section>
      <Section>
        <PrimaryButton
          label="Done"
          onPress={handleSubmit(async ({ note, name }) => {
            if (note !== report.note || name !== (savedName ?? '')) {
              if (!(await agreeToTerms())) return;
              await reportActions.edit(id, { note, name });
            }

            router.back();
          }, refuse)}
        />
      </Section>
      <Section>
        <ActionRow
          label="Delete this report"
          danger
          onPress={() => {
            Alert.alert('Delete this report?', "This can't be undone.", [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: () => {
                  router.back();
                  void reportActions.remove(id);
                },
              },
            ]);
          }}
        />
      </Section>
    </Form>
  );
};

/** Adds to a report already made here. Nothing on this screen has to be filled in. */
export default function ReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { own } = useReports();
  const report = own(id);
  if (report) return <Editor key={id} own={report} />;

  return (
    <Form>
      <Section>
        <Paragraph muted>This report is no longer here.</Paragraph>
      </Section>
    </Form>
  );
}
