import { Alert } from 'react-native';
import { ActionRow, InfoRow, Paragraph, Section } from '@/components/form';
import { showError } from '@/components/ui';
import { groupActions } from '@/actions/groupActions';
import { useFlaggedGroups } from '@/hooks/useFlaggedGroups';

/** For organizers: group names and tags that people reported. */
export const FlaggedGroups = ({ organizerKey }: { organizerKey: string }) => {
  const { groups, refresh } = useFlaggedGroups(organizerKey);

  return (
    <>
      <Section
        title="Reported groups"
        footer="Two reports hide a group from the map until you keep or remove it."
      >
        {groups?.length ? null : (
          <Paragraph muted>
            {groups ? 'Nothing reported.' : 'Not loaded yet.'}
          </Paragraph>
        )}
        <ActionRow label="Check again" onPress={refresh} />
      </Section>
      {groups?.map(({ id, name, tag, flags, removed }) => (
        <Section key={id}>
          <InfoRow
            title={name}
            detail={tag || undefined}
            value={
              removed
                ? 'Removed'
                : flags === 1
                  ? '1 report'
                  : `${String(flags)} reports`
            }
          />
          {removed ? null : (
            <>
              <ActionRow
                label="Keep it"
                onPress={async () => {
                  await groupActions.keepGroup(organizerKey, id);
                  await refresh();
                }}
              />
              <ActionRow
                label="Remove from the map"
                danger
                onPress={() => {
                  Alert.alert(
                    `Remove ${name}?`,
                    "People outside the group won't see it again for as long as it exists. This can't be undone.",
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Remove',
                        style: 'destructive',
                        onPress: () => {
                          groupActions
                            .removeGroup(organizerKey, id)
                            .then(refresh)
                            .catch(showError);
                        },
                      },
                    ],
                  );
                }}
              />
            </>
          )}
        </Section>
      ))}
    </>
  );
};
