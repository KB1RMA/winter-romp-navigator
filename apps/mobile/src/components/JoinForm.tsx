import { groupActions } from '@/actions/groupActions';
import { useState } from 'react';
import { useAppState } from '@/hooks/useAppState';
import { PrimaryButton, Section, TextRow } from './form';

export const JoinForm = ({
  initialCode = '',
  onDone,
}: {
  initialCode?: string;
  onDone?: () => void;
}) => {
  const { profile } = useAppState();
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const hasName = profile.name.trim().length > 0;

  return (
    <>
      <Section
        title="You"
        {...(hasName
          ? {}
          : { footer: 'Add your name so your group knows who you are.' })}
      >
        <TextRow
          label="Name"
          placeholder="Name or callsign"
          autoCorrect={false}
          autoCapitalize="words"
          defaultValue={profile.name}
          onChangeText={(next) => {
            void groupActions.setProfile({ name: next });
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
      <Section title="Join a group">
        <TextRow
          label="Group code"
          placeholder="6 characters"
          autoCorrect={false}
          autoCapitalize="characters"
          defaultValue={initialCode}
          onChangeText={setCode}
          maxLength={6}
        />
      </Section>
      <Section>
        <PrimaryButton
          label="Join"
          disabled={!hasName || code.trim().length !== 6}
          onPress={async () => {
            await groupActions.joinGroup(code.trim().toUpperCase());
            onDone?.();
          }}
        />
      </Section>
      {initialCode ? null : (
        <>
          <Section title="Start a group">
            <TextRow
              label="Group name"
              placeholder="Required"
              autoCorrect={false}
              autoCapitalize="words"
              onChangeText={setName}
              maxLength={40}
            />
            <TextRow
              label="Tag"
              placeholder="Series trucks, beginners"
              autoCorrect={false}
              onChangeText={setTag}
              maxLength={40}
            />
          </Section>
          <Section>
            <PrimaryButton
              label="Start group"
              disabled={!hasName || !name.trim()}
              onPress={() => groupActions.createGroup(name, tag)}
            />
          </Section>
        </>
      )}
    </>
  );
};
