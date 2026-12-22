import * as SecureStore from 'expo-secure-store';

const KEY = 'organizer-key';

export const loadOrganizerKey = () => SecureStore.getItemAsync(KEY);
export const saveOrganizerKey = (key: string) =>
  SecureStore.setItemAsync(KEY, key);
export const deleteOrganizerKey = () => SecureStore.deleteItemAsync(KEY);
