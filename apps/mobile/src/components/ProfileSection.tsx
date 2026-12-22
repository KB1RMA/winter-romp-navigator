import { groupActions } from '@/actions/groupActions';
import { useState } from 'react';
import { useAppState } from '@/hooks/useAppState';
import { ActionRow, InfoRow, Section, TextRow } from './form';

/** Who this person is to their group. Asks only for what is missing. */
export const ProfileSection = () => {
  const { profile } = useAppState();
  // Decided once, so the fields don't vanish while someone is typing.
  const [editing, setEditing] = useState(!profile.name.trim());

  if (!editing) {
    return (
      <Section title="You">
        <InfoRow title={profile.name} detail={profile.truck} />
        <ActionRow
          label="Change name or truck"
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
    </Section>
  );
};
