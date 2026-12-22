import {
  CameraView,
  PermissionStatus,
  useCameraPermissions,
} from 'expo-camera';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CloseButton } from '@/components/CloseButton';
import { Form, Paragraph, PrimaryButton, Section } from '@/components/form';
import { useForeground } from '@/hooks/useForeground';
import { parseInvite } from '@/model/invite';

const NoCamera = ({ blocked }: { blocked: boolean }) => (
  <Form>
    <Section title="No camera">
      <Paragraph>
        {blocked
          ? 'Romp Navigator needs the camera to scan a QR code. You can also close this and enter the group code.'
          : "The camera didn't start. Close this and enter the group code instead."}
      </Paragraph>
    </Section>
    {blocked ? (
      <Section>
        <PrimaryButton
          label="Open settings"
          onPress={() => Linking.openSettings()}
        />
      </Section>
    ) : null}
  </Form>
);

/** Only opened to scan, so it asks for the camera right away. */
export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const foreground = useForeground();
  const [permission, , refreshPermission] = useCameraPermissions({
    request: true,
  });
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);
  const [unreadable, setUnreadable] = useState(false);

  // Someone may be coming back from settings.
  useEffect(() => {
    if (foreground) refreshPermission().catch(console.warn);
  }, [foreground, refreshPermission]);

  const scan = ({ data }: { data: string }) => {
    const invite = parseInvite(data);

    if (!invite) {
      setUnreadable(true);

      return;
    }

    setDone(true);
    router.replace({
      pathname: '/join/[code]',
      params: { code: invite.code, event: invite.eventCode },
    });
  };

  const denied = permission?.status === PermissionStatus.DENIED;

  return (
    <>
      <CloseButton />
      {denied || failed ? (
        <NoCamera blocked={denied} />
      ) : (
        <View style={styles.screen}>
          <Stack.Screen
            options={{
              headerTintColor: '#FFFFFF',
              headerStyle: { backgroundColor: '#000000' },
            }}
          />
          <StatusBar style="light" />
          {permission?.granted ? (
            <CameraView
              style={StyleSheet.absoluteFill}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onMountError={() => {
                setFailed(true);
              }}
              // It keeps reporting the same code for as long as it sees it.
              {...(done ? {} : { onBarcodeScanned: scan })}
            />
          ) : null}
          <View
            style={[styles.hint, { marginBottom: insets.bottom + 24 }]}
            accessibilityLiveRegion="polite"
          >
            <Text style={styles.hintText}>
              {unreadable
                ? "That isn't a Romp Navigator group. Look for the QR code on their Group tab."
                : "Point the camera at the QR code on a member's Group tab."}
            </Text>
          </View>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000000', justifyContent: 'flex-end' },
  hint: {
    alignSelf: 'center',
    maxWidth: 480,
    marginHorizontal: 24,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: '#000000B3',
  },
  hintText: {
    fontSize: 17,
    lineHeight: 23,
    textAlign: 'center',
    color: '#FFFFFF',
  },
});
