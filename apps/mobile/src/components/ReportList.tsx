import { router } from 'expo-router';
import { Alert } from 'react-native';
import { reportActions } from '@/actions/reportActions';
import { ActionRow, InfoRow, Paragraph, Section } from '@/components/form';
import { ReportPhoto } from '@/components/ReportPhoto';
import { showError } from '@/components/ui';
import { useNow } from '@/hooks/useNow';
import { useOrganizer } from '@/hooks/useOrganizer';
import { useReports } from '@/hooks/useReports';
import type { ObstacleReport } from '@/model/obstacles';
import {
  canConfirm,
  describeConfirmations,
  describeReport,
} from '@/model/reports';

const statusOf = ({
  problem,
  waiting,
  photoWaiting,
  flagged,
}: ObstacleReport) => {
  if (problem) return problem;
  if (waiting) return 'Waiting for signal to send. Only you can see it.';
  if (photoWaiting) return 'Sent. The photo is waiting for signal.';

  return flagged
    ? 'Flagged. The note and photo are hidden until an organizer looks.'
    : undefined;
};

const ask = (
  title: string,
  message: string,
  label: string,
  run: () => Promise<void>,
) => {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: label,
      style: 'destructive',
      onPress: () => {
        run().catch(showError);
      },
    },
  ]);
};

const ReportSection = ({
  report,
  latest,
  now,
}: {
  report: ObstacleReport;
  latest: boolean;
  now: number;
}) => {
  const { photoUri } = useReports();
  const { token, can } = useOrganizer();
  const { id, note, photo, mine, flagged } = report;
  const uri = photo ? photoUri(id) : null;
  const status = statusOf(report);

  return (
    <Section
      {...(latest ? { title: 'Latest' } : {})}
      {...(status ? { footer: status } : {})}
    >
      <InfoRow
        title={describeReport(report, now)}
        detail={
          [mine ? 'Your report' : null, describeConfirmations(report, now)]
            .filter(Boolean)
            .join(' · ') || undefined
        }
      />
      {note ? <Paragraph>{note}</Paragraph> : null}
      {uri ? <ReportPhoto uri={uri} /> : null}
      {photo && !uri ? (
        <Paragraph muted>The photo loads when there is signal.</Paragraph>
      ) : null}
      {latest && canConfirm(report, now) ? (
        <ActionRow
          label="Still like this"
          onPress={() => reportActions.confirm(id)}
        />
      ) : null}
      {mine ? (
        <ActionRow
          label="Add to it or delete it"
          opens
          onPress={() => {
            router.push({ pathname: '/report/[id]', params: { id } });
          }}
        />
      ) : flagged ? null : (
        <ActionRow
          label="Flag this report"
          onPress={() => {
            ask(
              'Flag this report?',
              'For anything offensive, private or plainly made up. Its note and photo disappear for you now. If someone else flags it too, they are hidden from everyone until an organizer looks.',
              'Flag',
              () => reportActions.flag(id),
            );
          }}
        />
      )}
      {mine ? null : (
        <ActionRow
          label="Block whoever posted this"
          onPress={() => {
            ask(
              'Block this person?',
              'You will no longer see this or their other reports, and the organizers are told about this one.',
              'Block',
              () => reportActions.block(id),
            );
          }}
        />
      )}
      {token && can('moderate') && !mine ? (
        <ActionRow
          label="Remove for everyone"
          danger
          onPress={() => {
            ask(
              'Remove this report?',
              'It is deleted for everyone, along with its photo.',
              'Remove',
              () => reportActions.removeAny(token, id),
            );
          }}
        />
      ) : null}
    </Section>
  );
};

/** Everything people said about one place, newest first. */
export const ReportList = ({ reports }: { reports: ObstacleReport[] }) => {
  const now = useNow();

  return reports.map((report, index) => (
    <ReportSection
      key={report.id}
      report={report}
      latest={index === 0}
      now={now}
    />
  ));
};
