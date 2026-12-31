import { Linking } from 'react-native';
import { commitUrl, type Commit } from '@/model/build';
import { pageUrl } from '@/services/api';
import { getState, setState } from '@/storage/appState';

export const aboutActions = {
  openPage: (page: 'privacy' | 'terms' | 'support') =>
    Linking.openURL(pageUrl(page)),
  openCommit: (commit: Commit) => Linking.openURL(commitUrl(commit)),
  termsAccepted: () => getState().termsAcceptedAt !== null,
  acceptTerms: () => setState({ termsAcceptedAt: Date.now() }),
  driveNoticeRead: () => setState({ driveNoticeSeen: true }),
};
