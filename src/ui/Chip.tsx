import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';

import type { ColorTokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { haptic } from './haptics';

interface ChipProps {
  label: string;
  accessibilityLabel: string;
  /** Adds a tick, so it doesn't depend on colour alone. */
  selected: boolean;
  colors: { fill: keyof ColorTokens; text: keyof ColorTokens };
  onPress: () => void;
  testID?: string;
}

/** A pill to pick something with (DESIGN §9 Chips). */
export function Chip({ label, accessibilityLabel, selected, colors, onPress, testID }: ChipProps) {
  const theme = useTheme();
  const hitSlop = (theme.size.minTapTarget - theme.size.chipHeight) / 2;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      onPress={() => {
        if (!selected) haptic('selection');
        onPress();
      }}
      hitSlop={{ top: hitSlop, bottom: hitSlop }}
      style={({ pressed }) => [
        styles.chip,
        {
          minHeight: theme.size.chipHeight,
          borderRadius: theme.radius.pill,
          paddingHorizontal: theme.space.md,
          gap: theme.space.xs,
          backgroundColor: theme.colors[pressed ? 'surfacePressed' : colors.fill],
        },
      ]}
    >
      {selected ? (
        <Ionicons name="checkmark" size={theme.size.iconSmall} color={theme.colors[colors.text]} />
      ) : null}
      <AppText variant="label" color={colors.text}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center' },
});
