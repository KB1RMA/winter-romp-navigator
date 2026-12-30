import { OrganizerGate } from '@/components/OrganizerGate';
import { SimulationControls } from '@/components/SimulationControls';

export default function SimulationScreen() {
  return (
    <OrganizerGate permission="simulate">
      {(token) => <SimulationControls token={token} />}
    </OrganizerGate>
  );
}
