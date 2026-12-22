import { reportActions } from '@/actions/reportActions';
import { ActionRow, InfoRow, Paragraph, Section } from '@/components/form';
import { ReportPhoto } from '@/components/ReportPhoto';
import { useFlaggedReports } from '@/hooks/useFlaggedReports';
import { useNow } from '@/hooks/useNow';
import { describeReport } from '@/model/reports';

/** For organizers: reports that people flagged, to keep or remove. */
export const FlaggedReports = ({ organizerKey }: { organizerKey: string }) => {
  const { reports, refresh } = useFlaggedReports(organizerKey);
  const now = useNow();

  return (
    <>
      <Section
        title="Flagged trail reports"
        footer="Two flags hide a report's note and photo from everyone until you keep or remove it."
      >
        {reports?.length ? null : (
          <Paragraph muted>
            {reports ? 'Nothing flagged.' : 'Not loaded yet.'}
          </Paragraph>
        )}
        <ActionRow label="Check again" onPress={refresh} />
      </Section>
      {reports?.map(
        ({ id, obstacleName, note, photoUri, flags, ...report }) => (
          <Section key={id}>
            <InfoRow
              title={describeReport(report, now)}
              detail={obstacleName || undefined}
              value={flags === 1 ? '1 flag' : `${flags} flags`}
            />
            {note ? <Paragraph>{note}</Paragraph> : null}
            {photoUri ? <ReportPhoto uri={photoUri} /> : null}
            <ActionRow
              label="Keep it"
              onPress={async () => {
                await reportActions.keep(organizerKey, id);
                await refresh();
              }}
            />
            <ActionRow
              label="Remove for everyone"
              danger
              onPress={async () => {
                await reportActions.removeAny(organizerKey, id);
                await refresh();
              }}
            />
          </Section>
        ),
      )}
    </>
  );
};
