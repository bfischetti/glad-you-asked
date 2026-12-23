import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { isFixedTag } from '@/domain/tags';
import { t } from '@/i18n';
import type { ColorTokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { haptic } from './haptics';

interface TagChipsProps {
  /** Without the `#`, in the order to show. */
  tags: readonly string[];
  /** Tags the focused Bullet already has. */
  selected: readonly string[];
  onPress: (tag: string) => void;
}

type ChipColors = { fill: keyof ColorTokens; text: keyof ColorTokens };

function chipColors(tag: string, selected: boolean): ChipColors {
  // A fixed Tag keeps its own colour when selected: the tick shows the difference.
  if (isFixedTag(tag)) return { fill: `${tag}Soft`, text: tag };
  if (selected) return { fill: 'accentSoft', text: 'accentText' };
  // The bar itself is surfaceMuted, the usual chip fill.
  return { fill: 'surface', text: 'text' };
}

/** Tag chips for the bar above the keyboard; scrolls sideways (docs/design/screens/03). */
export function TagChips({ tags, selected, onPress }: TagChipsProps) {
  const theme = useTheme();
  const hitSlop = (theme.size.minTapTarget - theme.size.chipHeight) / 2;
  return (
    <ScrollView
      horizontal
      // The keyboard stays up, and the first tap reaches the chip.
      keyboardShouldPersistTaps="always"
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={[
        styles.content,
        {
          minHeight: theme.size.minTapTarget,
          paddingHorizontal: theme.size.screenPadding,
          gap: theme.space.sm,
        },
      ]}
    >
      {tags.map((tag) => {
        const isSelected = selected.includes(tag);
        const colors = chipColors(tag, isSelected);
        return (
          <Pressable
            key={tag}
            testID={`chip-${tag}`}
            accessibilityRole="button"
            accessibilityLabel={t('capture.tagA11y', { tag })}
            accessibilityState={{ selected: isSelected }}
            onPress={() => {
              if (!isSelected) haptic('selection');
              onPress(tag);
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
            {isSelected ? (
              <Ionicons
                name="checkmark"
                size={theme.size.iconSmall}
                color={theme.colors[colors.text]}
              />
            ) : null}
            <AppText variant="label" color={colors.text}>
              #{tag}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center' },
});
