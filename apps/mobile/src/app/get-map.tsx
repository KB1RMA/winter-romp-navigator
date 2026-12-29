import { EventGate } from '@/components/EventGate';
import { Form } from '@/components/form';
import { MapDownload } from '@/components/MapDownload';

/** Signs in and waits for approval if need be, then downloads the trail map. */
export default function GetMapScreen() {
  return (
    <EventGate>
      <Form>
        <MapDownload />
      </Form>
    </EventGate>
  );
}
