import { setState } from '@/storage/appState';

export { askPermission } from '@/services/permissions';

export const finishSetup = () => setState({ setupDone: true });
