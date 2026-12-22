import { router } from 'expo-router';
import { Button } from '@/components/ui';
import { useReports } from '@/hooks/useReports';
import { conditionLabel } from '@/model/reports';

/** For someone who reported with one tap while driving, and may have stopped by now. */
export const UnfinishedReport = ({ now }: { now: number }) => {
  const { unfinished, photosWork } = useReports();
  const own = unfinished(now);
  if (!own) return null;
  const { id, report } = own;

  return (
    <Button
      label={`Add a ${photosWork ? 'photo or note' : 'note'} to “${conditionLabel(report.condition)}”`}
      kind="secondary"
      onPress={() => {
        router.push({ pathname: '/report/[id]', params: { id } });
      }}
    />
  );
};
