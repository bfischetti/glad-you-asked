import { ScrollView, StyleSheet } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';
import { Chip } from '@/ui/Chip';

interface TagFilterProps {
  /** Free-form Tags without the `#`, in the order to show. */
  tags: readonly string[];
  /** Null while all Notes show. */
  active: string | null;
  onChange: (tag: string | null) => void;
}

/** "All" and a chip per Tag, one picked at a time; scrolls sideways to the screen's edges. */
export function TagFilter({ tags, active, onChange }: TagFilterProps) {
  const theme = useTheme();
  const colors = (selected: boolean) =>
    selected
      ? ({ fill: 'accentSoft', text: 'accentText' } as const)
      : ({ fill: 'surfaceMuted', text: 'text' } as const);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -theme.size.screenPadding }}
      contentContainerStyle={[
        styles.content,
        {
          minHeight: theme.size.minTapTarget,
          paddingHorizontal: theme.size.screenPadding,
          gap: theme.space.sm,
        },
      ]}
    >
      <Chip
        testID="filter-all"
        label={t('brief.filterAll')}
        accessibilityLabel={t('brief.filterAllA11y')}
        selected={active === null}
        colors={colors(active === null)}
        onPress={() => onChange(null)}
      />
      {tags.map((tag) => (
        <Chip
          key={tag}
          testID={`filter-tag-${tag}`}
          label={`#${tag}`}
          accessibilityLabel={t('brief.filterTagA11y', { tag })}
          selected={active === tag}
          colors={colors(active === tag)}
          onPress={() => onChange(tag)}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ content: { alignItems: 'center' } });
