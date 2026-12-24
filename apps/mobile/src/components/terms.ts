import { Alert } from 'react-native';
import { aboutActions } from '@/actions/aboutActions';
import { showError } from './ui';

export const TERMS_SUMMARY =
  'Nothing abusive, hateful, threatening or sexual, and nothing about other people without their consent. What breaks this is removed.';

/** Asked once, before posting anything others can see. Resolves to whether they agreed. */
export const agreeToTerms = () =>
  aboutActions.termsAccepted()
    ? Promise.resolve(true)
    : new Promise<boolean>((resolve) => {
        Alert.alert('Before you post', TERMS_SUMMARY, [
          {
            text: 'Read the terms',
            onPress: () => {
              aboutActions.openPage('terms').catch(showError);
              resolve(false);
            },
          },
          {
            text: 'Cancel',
            style: 'cancel',
            onPress: () => {
              resolve(false);
            },
          },
          {
            text: 'I agree',
            onPress: () => {
              aboutActions.acceptTerms().catch(showError);
              resolve(true);
            },
          },
        ]);
      });
