import { RNHostView } from '@expo/ui';
import { Image } from 'react-native';

/** A photo as a row in a `Form`. */
export const ReportPhoto = ({ uri }: { uri: string }) => (
  <RNHostView matchContents={{ vertical: true }}>
    <Image
      accessibilityLabel="Photo in this report"
      source={{ uri }}
      resizeMode="contain"
      style={{ width: '100%', height: 260 }}
    />
  </RNHostView>
);
