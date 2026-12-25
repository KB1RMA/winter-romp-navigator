import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/components/ui';
import { useLayout } from '@/hooks/useLayout';

type Covered = { top: number; right: number; left: number };

/** Small print in the corner of a map, clear of the buttons. Touches go through it. */
export const MapFacts = ({
  covered,
  children,
}: {
  covered: Covered;
  children: ReactNode;
}) => {
  const { tablet } = useLayout();
  // The compass stays in the other corner when the rest of the buttons move away.
  const compass = tablet ? 80 : 60;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.place,
        {
          top: covered.top + 10,
          left: covered.left + 10,
          right: Math.max(covered.right, compass) + 10,
        },
      ]}
    >
      <View style={styles.facts}>{children}</View>
    </View>
  );
};

export const Fact = ({ children }: { children: string }) => (
  <Text maxFontSizeMultiplier={1.3} style={styles.fact}>
    {children}
  </Text>
);

const styles = StyleSheet.create({
  place: { position: 'absolute', alignItems: 'flex-start' },
  facts: {
    backgroundColor: 'rgba(16,22,15,0.72)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  fact: { fontSize: 14, fontWeight: '600', color: colors.card },
});
