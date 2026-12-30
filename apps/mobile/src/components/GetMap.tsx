import { router } from 'expo-router';
import { syncMap } from '@/actions/mapActions';
import { useWaitingCount } from '@/hooks/useAccessRequests';
import { useManagesPeople } from '@/hooks/useAccount';
import { useMapData, useMapStatus } from '@/hooks/useMapData';
import { useNotifications } from '@/hooks/useNotifications';
import { waitingLabel } from '@/model/people';
import { ActionRow, Form, Paragraph, PrimaryButton, Section } from './form';
import { MapDownload } from './MapDownload';

/** What an administrator should know from the start: people are waiting on them. */
const ForAdministrators = () => {
  const managesPeople = useManagesPeople();
  const waiting = useWaitingCount();
  const { allowed, enable } = useNotifications();
  if (!managesPeople) return null;

  return (
    <Section
      title="You're an administrator"
      footer="People ask to join with a profile. Approve those you can match to a registration. This is also in the menu at the top left."
    >
      <ActionRow
        label="Requests to join"
        detail={waiting > 0 ? waitingLabel(waiting) : 'Nobody is waiting'}
        opens
        onPress={() => {
          router.push('/organizer/requests', { withAnchor: true });
        }}
      />
      {allowed ? null : (
        <ActionRow
          label="Turn on notifications"
          detail="To hear when someone asks to join"
          onPress={enable}
        />
      )}
    </Section>
  );
};

/** The last step of getting in. The first download waits for a tap, so that nobody misses it. */
export const GetMap = ({ onLater }: { onLater: () => void }) => {
  const { builtAt } = useMapData();
  const { syncing, problem } = useMapStatus();

  return (
    <Form>
      {builtAt === null ? (
        <>
          <Section title="You're in. Now get the map">
            <Paragraph>
              The trail map is not on this device yet. Download it now, while
              you have a signal.
            </Paragraph>
            <Paragraph muted>
              There may be no signal on the trails. Once downloaded, the map
              works without one.
            </Paragraph>
          </Section>
          <Section {...(problem ? { footer: problem } : {})}>
            <PrimaryButton
              label={syncing ? 'Downloading…' : 'Download the trail map'}
              busyLabel="Downloading…"
              disabled={syncing}
              onPress={syncMap}
            />
          </Section>
          <Section footer="Until then the app has no trails to show.">
            <ActionRow label="Not now" onPress={onLater} />
          </Section>
        </>
      ) : (
        <>
          <MapDownload />
          <Section>
            <PrimaryButton
              label="Open the map"
              onPress={() => {
                router.dismissTo('/');
              }}
            />
          </Section>
        </>
      )}
      <ForAdministrators />
    </Form>
  );
};
