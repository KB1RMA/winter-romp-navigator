import type { WrongWayAlert } from '@/model/wrongWay';
import { setState } from '@/storage/appState';

export const changeWrongWayAlert = (wrongWayAlert: WrongWayAlert) =>
  setState({ wrongWayAlert });
