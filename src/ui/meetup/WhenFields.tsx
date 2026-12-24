import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { withDate, withTime } from '@/domain/meetup';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { formatTime, formatWeekdayDate } from '@/i18n/format';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';

type Mode = 'date' | 'time';

interface WhenFieldsProps {
  value: Date;
  now: Date;
  /** Outlines the time as wrong. */
  past: boolean;
  onChange: (start: Date) => void;
}

/**
 * The date and the time of a Meetup, each with the native picker: iOS's compact controls,
 * Android's Material dialogs. Dates before today can't be picked; a past time today can,
 * and the form explains it.
 */
export function WhenFields({ value, now, past, onChange }: WhenFieldsProps) {
  const theme = useTheme();
  const ctx = deviceFormatContext();
  const pick = (mode: Mode, picked: Date) =>
    onChange(mode === 'date' ? withDate(value, picked) : withTime(value, picked));

  const openAndroid = (mode: Mode) =>
    DateTimePickerAndroid.open({
      value,
      mode,
      is24Hour: ctx.uses24hourClock ?? undefined,
      minimumDate: mode === 'date' ? now : undefined,
      onChange: (event, picked) => {
        if (event.type === 'set' && picked) pick(mode, picked);
      },
    });

  const field = (mode: Mode, text: string) => {
    const name = t(mode === 'date' ? 'meetup.date' : 'meetup.time');
    const box = {
      minHeight: theme.size.minTapTarget,
      borderRadius: theme.radius.md,
      borderColor: past && mode === 'time' ? theme.colors.danger : 'transparent',
      backgroundColor: theme.colors.surfaceMuted,
      paddingHorizontal: theme.space.md,
      gap: theme.space.sm,
    };
    if (Platform.OS === 'ios') {
      return (
        <View style={[styles.field, box]}>
          <DateTimePicker
            testID={`meetup-${mode}`}
            accessibilityLabel={name}
            value={value}
            mode={mode}
            display="compact"
            minimumDate={mode === 'date' ? now : undefined}
            accentColor={theme.colors.accent}
            onChange={(_event, picked) => {
              if (picked) pick(mode, picked);
            }}
          />
        </View>
      );
    }
    return (
      <Pressable
        testID={`meetup-${mode}`}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${text}`}
        onPress={() => openAndroid(mode)}
        android_ripple={{ color: theme.colors.surfacePressed }}
        style={[styles.field, box]}
      >
        <AppText>{text}</AppText>
        <Ionicons
          name="chevron-down"
          size={theme.size.iconSmall}
          color={theme.colors.textSecondary}
        />
      </Pressable>
    );
  };

  return (
    <View style={[styles.row, { gap: theme.space.sm }]}>
      {field('date', formatWeekdayDate(value, ctx))}
      {field('time', formatTime(value, ctx))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  field: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, overflow: 'hidden' },
});
