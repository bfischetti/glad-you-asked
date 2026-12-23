import { useEffect, useEffectEvent } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/useTheme';

interface SnackbarProps {
  message: string;
  onHide: () => void;
  /** At most one, e.g. "Undo". Pressing it also hides the snackbar. */
  action?: { label: string; onPress: () => void };
  /** Leave room for the screen's bottom action dock. */
  aboveDock?: boolean;
}

/** A short message at the bottom of the screen that is announced and goes away by itself. */
export function Snackbar({ message, onHide, action, aboveDock = false }: SnackbarProps) {
  const { colors, type, space, size, radius, elevation, motion } = useTheme();
  const insets = useSafeAreaInsets();
  const hide = useEffectEvent(onHide);
  const dock = aboveDock ? size.primaryButtonHeight + space.sm * 2 : 0;

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
    const timer = setTimeout(hide, motion.snackbarMs);
    return () => clearTimeout(timer);
  }, [message, motion.snackbarMs]);

  return (
    <View
      testID="snackbar"
      style={[
        styles.snackbar,
        {
          bottom: insets.bottom + dock + space.lg,
          left: size.screenPadding,
          right: size.screenPadding,
          paddingHorizontal: space.lg,
          paddingVertical: action ? 0 : space.lg,
          gap: space.md,
          borderRadius: radius.md,
          backgroundColor: colors.snackbar,
          elevation: elevation.overlay.elevation,
        },
      ]}
    >
      <Text style={[type.callout, styles.message, { color: colors.onSnackbar }]}>{message}</Text>
      {action ? (
        <Pressable
          testID="snackbar-action"
          accessibilityRole="button"
          onPress={() => {
            action.onPress();
            onHide();
          }}
          style={[styles.action, { minHeight: size.minTapTarget, minWidth: size.minTapTarget }]}
        >
          <Text style={[type.bodyStrong, { color: colors.onSnackbar }]}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  snackbar: { position: 'absolute', flexDirection: 'row', alignItems: 'center' },
  message: { flex: 1 },
  action: { alignItems: 'center', justifyContent: 'center' },
});
