import { InfoRow, Section } from '@/components/form';
import { OrganizerGate } from '@/components/OrganizerGate';
import { useOrganizerStats } from '@/hooks/useOrganizer';

const TruckCount = ({ token }: { token: string }) => {
  const { stats, failed } = useOrganizerStats(token);

  return (
    <Section
      footer={`${failed ? "Can't update right now. " : ''}Counts trucks that shared a location in the last 15 minutes, so the real number may be higher.`}
    >
      <InfoRow
        title="On the trails now"
        value={stats ? String(stats.trucksOnTrails) : '–'}
      />
      {stats?.groups.map(({ id, name, tag, onTrails, sharing }) => (
        <InfoRow
          key={id}
          title={name}
          detail={tag}
          value={`${onTrails} of ${sharing}`}
        />
      ))}
    </Section>
  );
};

export default function TrucksScreen() {
  return (
    <OrganizerGate permission="moderate">
      {(token) => <TruckCount token={token} />}
    </OrganizerGate>
  );
}
