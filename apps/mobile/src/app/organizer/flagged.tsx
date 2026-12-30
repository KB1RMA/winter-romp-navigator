import { FlaggedGroups } from '@/components/FlaggedGroups';
import { FlaggedReports } from '@/components/FlaggedReports';
import { OrganizerGate } from '@/components/OrganizerGate';

export default function FlaggedScreen() {
  return (
    <OrganizerGate permission="moderate">
      {(token) => (
        <>
          <FlaggedReports token={token} />
          <FlaggedGroups token={token} />
        </>
      )}
    </OrganizerGate>
  );
}
