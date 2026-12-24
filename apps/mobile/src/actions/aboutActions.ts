import { Linking } from 'react-native';
import { pageUrl } from '@/services/api';
import { getState, setState } from '@/storage/appState';

export const aboutActions = {
  openPage: (page: 'privacy' | 'terms' | 'support') =>
    Linking.openURL(pageUrl(page)),
  termsAccepted: () => getState().termsAcceptedAt !== null,
  acceptTerms: () => setState({ termsAcceptedAt: Date.now() }),
  driveNoticeRead: () => setState({ driveNoticeSeen: true }),
};
