import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { motion } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Nothing for the first 300 ms, then three placeholder rows (DESIGN §9 Loading). */
export function SkeletonRows() {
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
            paddingHorizontal: theme.size.screenPadding,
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
