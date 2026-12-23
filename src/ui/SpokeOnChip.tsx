import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { toLocalDate, type LocalDate } from '@/domain/localDate';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { spokeOnLabel } from '@/i18n/labels';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { ModalHeader } from './ModalHeader';

interface SpokeOnChipProps {
  value: LocalDate;
  /** Without it the date is only shown: it belongs to a Meetup. */
  onChange?: (date: LocalDate) => void;
  /** On the bar above the keyboard, whose fill is the chip's usual one. */
  onBar?: boolean;
}

/** Local midday on a calendar date, so no time zone shifts it to another day. */
function middayOf(date: LocalDate): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12);
}

/**
 * "Spoke on Today ▾": opens the native date picker (dates only), up to today. iOS shows
 * an inline calendar in a sheet; Android the Material date dialog.
 */
export function SpokeOnChip({ value, onChange, onBar }: SpokeOnChipProps) {
  const theme = useTheme();
  const [iosOpen, setIosOpen] = useState(false);
  const today = toLocalDate(new Date());
  const label = spokeOnLabel(value, today, deviceFormatContext());

  const pick = (date: Date | undefined) => {
    if (date) {
      const picked = toLocalDate(date);
      onChange?.(picked > today ? today : picked);
    }
  };

  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: middayOf(value),
        mode: 'date',
        maximumDate: new Date(),
        onChange: (event, date) => {
          if (event.type === 'set') pick(date);
        },
      });
    } else {
      setIosOpen(true);
    }
  };

  if (!onChange) {
    return (
      <AppText testID="spoke-on" variant="label" color="textSecondary">
        {t('date.spokeOnChip', { date: label })}
      </AppText>
    );
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('capture.spokeOnA11y', { date: label })}
        testID="spoke-on"
        onPress={open}
        hitSlop={{ top: 6, bottom: 6 }}
        style={({ pressed }) => [
          styles.chip,
          {
            minHeight: theme.size.chipHeight,
            borderRadius: theme.radius.pill,
            paddingHorizontal: theme.space.md,
            gap: theme.space.xs,
            backgroundColor: pressed
              ? theme.colors.surfacePressed
              : onBar
                ? theme.colors.surface
                : theme.colors.surfaceMuted,
          },
        ]}
      >
        <AppText variant="label">{t('date.spokeOnChip', { date: label })}</AppText>
        <Ionicons
          name="chevron-down"
          size={theme.size.iconSmall}
          color={theme.colors.textSecondary}
        />
      </Pressable>

      {Platform.OS === 'ios' ? (
        <Modal
          visible={iosOpen}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setIosOpen(false)}
        >
          <View
            style={[
              styles.sheet,
              { backgroundColor: theme.colors.surface, padding: theme.space.lg },
            ]}
          >
            <ModalHeader onClose={() => setIosOpen(false)} />
            <DateTimePicker
              testID="date-picker"
              value={middayOf(value)}
              mode="date"
              display="inline"
              maximumDate={new Date()}
              accentColor={theme.colors.accent}
              onChange={(_event, date) => {
                pick(date);
                setIosOpen(false);
              }}
            />
          </View>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
  sheet: { flex: 1 },
});
