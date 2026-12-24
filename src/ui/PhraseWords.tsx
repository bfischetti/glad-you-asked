import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

/** Fits two digits at the default text size, so that every word starts at the same place. */
const NUMBER_WIDTH = 24;

/** Above this, two columns could break a word. */
const MAX_TWO_COLUMN_SCALE = 1.3;

/** The words of a Recovery phrase, numbered. Two columns that read down, or one with large text. */
export function PhraseWords({ phrase }: { phrase: string }) {
  const theme = useTheme();
  const words = phrase.split(' ').map((word, index) => ({ word, position: index + 1 }));
  const half = words.length / 2;
  const { fontScale } = useWindowDimensions();
  const twoColumns = fontScale <= MAX_TWO_COLUMN_SCALE;
  const columns = twoColumns ? [words.slice(0, half), words.slice(half)] : [words];
  return (
    <View
      style={[
        styles.columns,
        {
          gap: theme.space.lg,
          padding: theme.space.lg,
          borderRadius: theme.radius.md,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      {columns.map((column, index) => (
        <View key={index} style={[styles.fill, { gap: theme.space.md }]}>
          {column.map(({ word, position }) => (
            <View
              key={position}
              testID={`phrase-word-${position}`}
              accessible
              accessibilityLabel={t('phrase.wordA11y', { position, word })}
              style={[styles.word, { gap: theme.space.md }]}
            >
              <AppText
                color="textSecondary"
                style={[styles.number, { minWidth: NUMBER_WIDTH * fontScale }]}
              >
                {position}
              </AppText>
              <AppText variant="bodyStrong">{word}</AppText>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  columns: { flexDirection: 'row', borderWidth: StyleSheet.hairlineWidth },
  word: { flexDirection: 'row' },
  number: { textAlign: 'right', fontVariant: ['tabular-nums'] },
});
