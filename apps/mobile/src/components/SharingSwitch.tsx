import { useState } from 'react';
import {
  requestPreciseLocation,
  startSharing,
  stopSharing,
} from '@/actions/locationActions';
import { useAppState } from '@/hooks/useAppState';
import { useNow } from '@/hooks/useNow';
import { formatTime } from '@/model/geo';
import { sharingProblem } from '@/model/sharing';
import { Section, SwitchRow } from './form';

const LABEL = 'Share my location';
const OLD_POSITION =
  'Your group may still see your last position. It is removed once this app is open and has a signal.';
/** Google Play wants this said before sharing starts. */
const WHILE_SHARING =
  'Once on, sharing continues while you use another app or the screen is off, and turns itself off after 10 hours.';

/** Starts and stops sharing with the group this phone is in. */
export const SharingSwitch = () => {
  const now = useNow();
  const { session, sharingUntil, positionToClear, lastSent, usableFixAt } =
    useAppState();
  const removing =
    positionToClear !== null && positionToClear.token === session?.token;
  // The first time, this waits for an answer about location access.
  const [starting, setStarting] = useState(false);

  const change = async (on: boolean) => {
    if (!on) return stopSharing();
    setStarting(true);

    try {
      await startSharing();
    } finally {
      setStarting(false);
    }
  };

  const problem = sharingProblem({ lastSent, usableFixAt }, now);
  const footer = sharingUntil
    ? problem
      ? `${problem} Sharing stays on until ${formatTime(sharingUntil)}.`
      : `Your group can see your truck until ${formatTime(sharingUntil)}, even while you use another app or the screen is off.`
    : `${removing ? OLD_POSITION : "Your group can't see your truck."} ${WHILE_SHARING}`;

  return (
    <Section footer={footer}>
      <SwitchRow
        label={LABEL}
        value={sharingUntil !== null || starting}
        disabled={starting}
        onChange={change}
      />
    </Section>
  );
};

/** Whether to start sharing as soon as this phone is in a group. Off until someone turns it on. */
export const SharingChoice = ({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
}) => (
  <Section
    footer={`Only your group sees where you are. ${WHILE_SHARING} You can stop it at any time.`}
  >
    <SwitchRow
      label={LABEL}
      value={value}
      onChange={async (on) => {
        onChange(on);
        if (!on) return;

        try {
          // Asked for now, so joining can't end in a refusal.
          await requestPreciseLocation();
        } catch (error) {
          onChange(false);
          throw error;
        }
      }}
    />
  </Section>
);
