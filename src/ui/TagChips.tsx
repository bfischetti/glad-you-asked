import { ScrollView, StyleSheet } from 'react-native';

import { isFixedTag } from '@/domain/tags';
import { t } from '@/i18n';
import type { ColorTokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Chip } from './Chip';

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
        return (
          <Chip
            key={tag}
            testID={`chip-${tag}`}
            label={`#${tag}`}
            accessibilityLabel={t('capture.tagA11y', { tag })}
            selected={isSelected}
            colors={chipColors(tag, isSelected)}
            onPress={() => onPress(tag)}
          />
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { alignItems: 'center' },
});
