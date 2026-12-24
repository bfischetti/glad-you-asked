import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, Ref } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type HostInstance } from 'react-native';

import { barMaxFontSizeMultiplier } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  icon?: ComponentProps<typeof Ionicons>['name'];
  /** After the label, e.g. an arrow for "goes on to the next step". */
  trailingIcon?: ComponentProps<typeof Ionicons>['name'];
  disabled?: boolean;
  /** Shows a spinner and ignores taps while its action runs. */
  busy?: boolean;
  /** `dock`: full-width, 56 high. `compact`: the accessory-bar size. */
  size?: 'dock' | 'compact';
  /** For a button that deletes. */
  destructive?: boolean;
  testID?: string;
  ref?: Ref<HostInstance>;
}

/** The screen's one filled accent button. */
export function PrimaryButton({
  label,
  onPress,
  icon,
  trailingIcon,
  disabled,
  busy = false,
  size = 'dock',
  destructive = false,
  testID,
  ref,
}: PrimaryButtonProps) {
  const theme = useTheme();
  const content = destructive ? 'onDanger' : 'onAccent';
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      // Without it, the icon's glyph becomes part of the name read out.
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      testID={testID}
      android_ripple={{ color: destructive ? theme.colors.dangerSoft : theme.colors.accentPressed }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: size === 'dock' ? theme.size.primaryButtonHeight : theme.size.minTapTarget,
          paddingHorizontal: size === 'dock' ? theme.space.xl : theme.space.lg,
          borderRadius: theme.radius.pill,
          backgroundColor: destructive
            ? theme.colors.danger
            : pressed
              ? theme.colors.accentPressed
              : theme.colors.accent,
          opacity: disabled ? 0.4 : destructive && pressed ? 0.8 : 1,
        },
      ]}
    >
      <View style={[styles.content, { gap: theme.space.sm }]}>
        {busy ? <ActivityIndicator color={theme.colors[content]} /> : null}
        {icon ? (
          <Ionicons name={icon} size={theme.size.icon} color={theme.colors[content]} />
        ) : null}
        <AppText
          variant="bodyStrong"
          color={content}
          maxFontSizeMultiplier={size === 'compact' ? barMaxFontSizeMultiplier : undefined}
        >
          {label}
        </AppText>
        {trailingIcon ? (
          <Ionicons name={trailingIcon} size={theme.size.iconSmall} color={theme.colors[content]} />
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  content: { flexDirection: 'row', alignItems: 'center' },
});
