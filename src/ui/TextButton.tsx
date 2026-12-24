import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

interface TextButtonProps {
  label: string;
  /** When the label alone doesn't say what it does. */
  accessibilityLabel?: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  /** Marks an action that deletes something. */
  destructive?: boolean;
  /** Less prominent than the other actions around it. */
  quiet?: boolean;
  onPress: () => void;
  testID?: string;
}

/** A secondary action as text, without a fill. */
export function TextButton({
  label,
  accessibilityLabel = label,
  icon,
  destructive,
  quiet,
  onPress,
  testID,
}: TextButtonProps) {
  const theme = useTheme();
  const color = destructive ? 'danger' : quiet ? 'textSecondary' : 'accentText';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: theme.size.minTapTarget,
          minWidth: theme.size.minTapTarget,
          gap: theme.space.sm,
          opacity: pressed ? 0.6 : 1,
        },
      ]}
    >
      {icon ? (
        <Ionicons name={icon} size={theme.size.iconSmall} color={theme.colors[color]} />
      ) : null}
      <AppText variant="bodyStrong" color={color}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
