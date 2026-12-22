import { NativeTabs } from 'expo-router/native-tabs';
import { colors } from '@/components/ui';

export default function TabLayout() {
  return (
    <NativeTabs tintColor={colors.forest} minimizeBehavior="never">
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Map</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'map', selected: 'map.fill' }}
          md="map"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="group">
        <NativeTabs.Trigger.Label>Group</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'person.2', selected: 'person.2.fill' }}
          md="group"
        />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="news">
        <NativeTabs.Trigger.Label>News</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'megaphone', selected: 'megaphone.fill' }}
          md="campaign"
        />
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
