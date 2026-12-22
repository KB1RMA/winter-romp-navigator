import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ReportPicker } from '@/components/ReportPicker';
import { Body, Button, Card, Screen } from '@/components/ui';
import { findSpot } from '@/actions/reportActions';
import { useReports } from '@/hooks/useReports';
import type { LngLat } from '@/model/geo';

type Spot = { point: LngLat; at: number } | { error: string };

const locate = (): Promise<Spot> =>
  findSpot()
    .then((point) => ({ point, at: Date.now() }))
    .catch((error: unknown) => ({
      error: error instanceof Error ? error.message : 'Something went wrong',
    }));

/** Null while looking. */
const useSpot = (needed: boolean) => {
  const [spot, setSpot] = useState<Spot | null>(null);
  useEffect(() => {
    if (needed) void locate().then(setSpot);
  }, [needed]);

  return {
    spot,
    lookAgain: async () => {
      setSpot(null);
      setSpot(await locate());
    },
  };
};

/** `/report/new` is about where this device is, and `?obstacle=<id>` about that obstacle. */
export default function NewReportScreen() {
  const { obstacle: id } = useLocalSearchParams<{ obstacle?: string }>();
  const { find } = useReports();
  const [openedAt] = useState(Date.now);
  // Kept, because its id may change while this is open.
  const [obstacle] = useState(() => (id ? find(id) : null));
  const { spot, lookAgain } = useSpot(!obstacle);

  const onReported = ({ id: reportId }: { id: string }) => {
    router.replace({ pathname: '/report/[id]', params: { id: reportId } });
  };

  if (obstacle)
    return (
      <Screen>
        <Card>
          <ReportPicker
            about={{ obstacle }}
            at={openedAt}
            onReported={onReported}
          />
        </Card>
      </Screen>
    );

  return (
    <Screen>
      <Card>
        {!spot ? (
          <Body muted>Finding where you are…</Body>
        ) : 'error' in spot ? (
          <>
            <Body>{spot.error}</Body>
            <Button label="Try again" onPress={lookAgain} />
          </>
        ) : (
          <ReportPicker about={spot} at={spot.at} onReported={onReported} />
        )}
      </Card>
      <Body muted>
        If you are not at the place now, close this and tap it on the map.
      </Body>
    </Screen>
  );
}
