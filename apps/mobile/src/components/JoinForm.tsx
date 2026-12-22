import { groupActions } from '@/actions/groupActions';
import { useState } from 'react';
import { useAppState } from '@/hooks/useAppState';
import { Body, Button, Card, Field } from './ui';

const ProfileFields = () => {
  const { profile } = useAppState();

  return (
    <Card title="You">
      <Field
        label="Name or callsign"
        autoCorrect={false}
        value={profile.name}
        onChangeText={(name) => {
          void groupActions.setProfile({ name });
        }}
        maxLength={40}
      />
      <Field
        label="Truck"
        autoCorrect={false}
        placeholder="e.g. '95 Discovery, green"
        value={profile.truck}
        onChangeText={(truck) => {
          void groupActions.setProfile({ truck });
        }}
        maxLength={40}
      />
    </Card>
  );
};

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
      <ProfileFields />
      <Card title="Join a group">
        <Field
          label="Group code"
          autoCorrect={false}
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          maxLength={6}
        />
        <Button
          label="Join"
          disabled={!hasName || code.trim().length !== 6}
          onPress={async () => {
            await groupActions.joinGroup(code.trim().toUpperCase());
            onDone?.();
          }}
        />
      </Card>
      {initialCode ? null : (
        <Card title="Start a group">
          <Field
            label="Group name"
            autoCorrect={false}
            value={name}
            onChangeText={setName}
            maxLength={40}
          />
          <Field
            label="Tag (optional)"
            autoCorrect={false}
            placeholder="e.g. Series trucks, beginners"
            value={tag}
            onChangeText={setTag}
            maxLength={40}
          />
          <Button
            label="Start group"
            disabled={!hasName || !name.trim()}
            onPress={() => groupActions.createGroup(name, tag)}
          />
        </Card>
      )}
      {hasName ? null : (
        <Body muted>Add your name first so your group knows who you are.</Body>
      )}
    </>
  );
};
