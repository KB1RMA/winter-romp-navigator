import { groupActions } from '@/actions/groupActions';
import { router } from 'expo-router';
import { useState } from 'react';
import { useAccount } from '@/hooks/useAccount';
import { useAppState } from '@/hooks/useAppState';
import { ActionRow, InfoRow, Section, TextRow } from './form';

/** Who this person is to their group. Asks only for what is missing. */
export const ProfileSection = () => {
  const { profile } = useAppState();
  // Decided once, so the fields don't vanish while someone is typing.
  const [editing, setEditing] = useState(!profile.name.trim());
  const { account, signedIn } = useAccount();
  // An older server keeps no vehicle, so it is typed here instead.
  const keepsVehicle = signedIn && account?.vehicle !== undefined;
  const vehicleRow = keepsVehicle ? (
    <ActionRow
      label={profile.truck || 'Add your vehicle'}
      detail="Your vehicle"
      opens
      onPress={() => {
        router.push('/account/vehicle', { withAnchor: true });
      }}
    />
  ) : null;

  if (!editing) {
    return (
      <Section title="You">
        <InfoRow
          title={profile.name}
          detail={keepsVehicle ? undefined : profile.truck}
        />
        {vehicleRow}
        <ActionRow
          label={keepsVehicle ? 'Change name' : 'Change name or truck'}
          onPress={() => {
            setEditing(true);
          }}
        />
      </Section>
    );
  }

  return (
    <Section title="You" footer="Only your group sees this.">
      <TextRow
        label="Name"
        placeholder="Name or callsign"
        autoCorrect={false}
        autoCapitalize="words"
        defaultValue={profile.name}
        onChangeText={(name) => {
          void groupActions.setProfile({ name });
        }}
        maxLength={40}
      />
      {vehicleRow ?? (
        <TextRow
          label="Truck"
          placeholder="'95 Discovery, green"
          autoCorrect={false}
          defaultValue={profile.truck}
          onChangeText={(truck) => {
            void groupActions.setProfile({ truck });
          }}
          maxLength={40}
        />
      )}
    </Section>
  );
};
