import { Pressable, StyleSheet } from 'react-native';

import type { ImportantDate } from '@/db/importantDates';
import type { ComingDate } from '@/domain/importantDate';
import { deviceFormatContext } from '@/i18n/device';
import { formatDayMonth } from '@/i18n/format';
import { importantDateDetails, importantDateLabel } from '@/i18n/labels';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';

interface ImportantDateRowProps {
  date: ImportantDate & ComingDate;
  testID: string;
  isFirst: boolean;
  onPress: () => void;
}

/** "Birthday · 14 March", with how soon and how many years on a second line. */
export function ImportantDateRow({ date, testID, isFirst, onPress }: ImportantDateRowProps) {
  const theme = useTheme();
  const label = importantDateLabel(date);
  const day = formatDayMonth(date, deviceFormatContext());
  const details = importantDateDetails(date);
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={[label, day, ...details].join(', ')}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: theme.size.minTapTarget,
        justifyContent: 'center',
        paddingVertical: theme.space.xs,
        borderTopWidth: isFirst ? 0 : StyleSheet.hairlineWidth,
        borderColor: theme.colors.border,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <AppText variant="bodyStrong">
        {label}
        <AppText variant="callout">{` · ${day}`}</AppText>
      </AppText>
      {details.length > 0 ? (
        <AppText variant="callout" color="textSecondary">
          {details.join(' · ')}
        </AppText>
      ) : null}
    </Pressable>
  );
}
