import { useEffect, useEffectEvent } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/useTheme';

/** A short message at the bottom of the screen that is announced and goes away by itself. */
export function Snackbar({
  message,
  onHide,
  aboveDock = false,
}: {
  message: string;
  onHide: () => void;
  /** Leaves room for the primary button at the bottom of Home and the Brief. */
  aboveDock?: boolean;
}) {
  const { colors, type, space, size, radius, elevation, motion } = useTheme();
  const insets = useSafeAreaInsets();
  const hide = useEffectEvent(onHide);
  const dock = aboveDock ? size.primaryButtonHeight + space.sm : 0;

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
          padding: space.lg,
          borderRadius: radius.md,
          backgroundColor: colors.snackbar,
          elevation: elevation.overlay.elevation,
        },
      ]}
    >
      <Text style={[type.callout, { color: colors.onSnackbar }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ snackbar: { position: 'absolute' } });
