import CloseIcon from '@expo/material-symbols/close.xml';
import PersonIcon from '@expo/material-symbols/account_circle.xml';
import { router, Stack } from 'expo-router';

// The system's own header buttons, so they get its size, press effect and glass.

export const AccountButton = (container: {
  buttonContainerColor?: string;
  backgroundColor?: string;
}) => (
  <Stack.Toolbar placement="right" {...container}>
    <Stack.Toolbar.Button
      accessibilityLabel="Account"
      icon={process.env.EXPO_OS === 'ios' ? 'person.crop.circle' : PersonIcon}
      onPress={() => {
        router.push('/account');
      }}
    />
  </Stack.Toolbar>
);

/** For a screen opened on its own, over wherever someone was, which closing returns them to. */
export const CloseToWhereTheyWereButton = () => (
  <Stack.Toolbar placement="right">
    <Stack.Toolbar.Button
      accessibilityLabel="Close"
      icon={process.env.EXPO_OS === 'ios' ? 'xmark' : CloseIcon}
      onPress={() => {
        router.back();
      }}
    />
  </Stack.Toolbar>
);

export const CloseAccountButton = () => (
  <Stack.Toolbar placement="right">
    <Stack.Toolbar.Button
      accessibilityLabel="Close"
      icon={process.env.EXPO_OS === 'ios' ? 'xmark' : CloseIcon}
      onPress={() => {
        router.dismissTo('/');
      }}
    />
  </Stack.Toolbar>
);
