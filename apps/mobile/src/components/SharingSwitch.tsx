import { useState } from 'react';
import {
  requestLocation,
  startSharing,
  stopSharing,
} from '@/actions/locationActions';
import { useAppState } from '@/hooks/useAppState';
import { formatTime } from '@/model/geo';
import { Section, SwitchRow } from './form';

const LABEL = 'Share my location';

/** Starts and stops sharing with the group this phone is in. */
export const SharingSwitch = () => {
  const { sharingUntil } = useAppState();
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

  return (
    <Section
      footer={
        sharingUntil
          ? `Your group can see your truck until ${formatTime(sharingUntil)}, even while you use another app.`
          : "Your group can't see your truck. Sharing turns itself off after 10 hours."
      }
    >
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
  <Section footer="Only your group sees where you are. Sharing turns itself off after 10 hours, and you can stop it at any time.">
    <SwitchRow
      label={LABEL}
      value={value}
      onChange={async (on) => {
        onChange(on);
        if (!on) return;

        try {
          // Asked for now, so joining can't end in a refusal.
          await requestLocation();
        } catch (error) {
          onChange(false);
          throw error;
        }
      }}
    />
  </Section>
);
