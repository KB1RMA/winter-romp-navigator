import { NativeTabs } from 'expo-router/native-tabs';
import { colors } from '@/components/ui';
import { useLive } from '@/hooks/liveContext';
import { useWaitingCount } from '@/hooks/useAccessRequests';

export default function TabLayout() {
  const { group } = useLive();
  const waiting = group?.requests.length ?? 0;
  const toApprove = useWaitingCount();

  return (
    <NativeTabs
      tintColor={colors.accent}
      minimizeBehavior="never"
      // Android otherwise names only the chosen tab when there are this many.
      labelVisibilityMode="labeled"
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Map</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'map', selected: 'map.fill' }}
          md="map"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="trails">
        <NativeTabs.Trigger.Label>Trails</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="list.bullet" md="list" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="group">
        <NativeTabs.Trigger.Label>Group</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'person.2', selected: 'person.2.fill' }}
          md="group"
        />
        {waiting > 0 ? (
          <NativeTabs.Trigger.Badge>{String(waiting)}</NativeTabs.Trigger.Badge>
        ) : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="news">
        <NativeTabs.Trigger.Label>News</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'megaphone', selected: 'megaphone.fill' }}
          md="campaign"
        />
        {toApprove > 0 ? (
          <NativeTabs.Trigger.Badge>
            {String(toApprove)}
          </NativeTabs.Trigger.Badge>
        ) : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="scout">
        <NativeTabs.Trigger.Label>Scout</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'signpost.right', selected: 'signpost.right.fill' }}
          md="signpost"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
