import { router } from 'expo-router';
import { EventGate } from '@/components/EventGate';
import { GetMap } from '@/components/GetMap';
import { useMapLater } from '@/hooks/useMapData';

/** Where the approval notice and email lead. Signs in and waits for approval if need be. */
export default function GetMapScreen() {
  const { putOff } = useMapLater();

  return (
    <EventGate>
      <GetMap
        onLater={() => {
          putOff();
          router.dismissTo('/');
        }}
      />
    </EventGate>
  );
}
