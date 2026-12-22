import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '@/components/ui';
import { LiveProvider } from '@/hooks/LiveProvider';
import { useLayout } from '@/hooks/useLayout';
import { useStartup } from '@/hooks/useStartup';

const icon = (name: keyof typeof Ionicons.glyphMap) =>
  function TabIcon({ focused, size }: { focused: boolean; size: number }) {
    return (
      <Ionicons
        name={name}
        color={focused ? colors.forest : colors.muted}
        size={size}
      />
    );
  };

export default function RootLayout() {
  const loaded = useStartup();
  const { landscape } = useLayout();
  if (!loaded) return null;

  return (
    <LiveProvider>
      <StatusBar style="auto" />
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: colors.forest,
          headerTintColor: colors.forest,
          // Height is scarce in landscape, so the tabs move to the side.
          tabBarPosition: landscape ? 'left' : 'bottom',
          tabBarVariant: landscape ? 'material' : 'uikit',
          tabBarLabelPosition: 'below-icon',
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Map',
            headerShown: false,
            tabBarIcon: icon('map'),
          }}
        />
        <Tabs.Screen
          name="group"
          options={{ title: 'Group', tabBarIcon: icon('people') }}
        />
        <Tabs.Screen
          name="news"
          options={{ title: 'News', tabBarIcon: icon('megaphone') }}
        />
        <Tabs.Screen
          name="scout"
          options={{ title: 'Scout', tabBarIcon: icon('trail-sign') }}
        />
        <Tabs.Screen
          name="history"
          options={{ title: 'Trail history', headerShown: false, href: null }}
        />
        <Tabs.Screen
          name="join/[code]"
          options={{ title: 'Join a group', href: null }}
        />
      </Tabs>
    </LiveProvider>
  );
}
