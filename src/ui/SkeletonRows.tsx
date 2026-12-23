import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { motion } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/**
 * Nothing for the first 300 ms, then three placeholder rows (DESIGN §9 Loading). Pass
 * `padded={false}` inside something that already has the screen's side padding.
 */
export function SkeletonRows({ padded = true }: { padded?: boolean }) {
  const theme = useTheme();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), motion.loadingDelayMs);
    return () => clearTimeout(timer);
  }, []);
  if (!visible) return <View style={styles.fill} />;
  const block = (width: `${number}%`, height: number) => (
    <View
      style={{
        width,
        height,
        borderRadius: theme.radius.sm,
        backgroundColor: theme.colors.surfaceMuted,
      }}
    />
  );
  return (
    <View
      style={[styles.fill, { paddingTop: theme.space.xl }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {[0, 1, 2].map((i) => (
        <View
          key={i}
          style={{
            minHeight: theme.size.rowMinHeight,
            paddingHorizontal: padded ? theme.size.screenPadding : 0,
            justifyContent: 'center',
            gap: theme.space.xs,
          }}
        >
          {block('60%', 16)}
          {block('35%', 12)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
