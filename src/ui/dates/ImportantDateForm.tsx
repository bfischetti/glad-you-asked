import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ImportantDateDetails } from '@/db/importantDates';
import { readDate, type ImportantDateKind } from '@/domain/importantDate';
import { toLocalDate } from '@/domain/localDate';
import { tidyText } from '@/domain/tidyText';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { monthNames } from '@/i18n/format';
import { badDayMessage, badYearMessage, dateReminderPreview } from '@/i18n/labels';
import { useReminderPermission } from '@/notifications/useReminderPermission';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { Chip } from '@/ui/Chip';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { FieldRow, FormScrollView } from '@/ui/FormScrollView';
import { KeyboardFrame } from '@/ui/KeyboardFrame';
import { ModalHeader } from '@/ui/ModalHeader';
import { ReminderNote } from '@/ui/ReminderNote';
import { TextButton } from '@/ui/TextButton';
import { TextField } from '@/ui/TextField';
import { useLargeText } from '@/ui/useLargeText';
import { useSheetForm } from '@/ui/useSheetForm';

interface Fields {
  readonly kind: ImportantDateKind;
  readonly label: string;
  readonly month: number | null;
  readonly day: string;
  readonly year: string;
}

interface ImportantDateFormProps {
  friend: { readonly name: string; readonly archived: boolean };
  /** The one to edit; null to add one. */
  stored: ImportantDateDetails | null;
  /** Then a new one is probably something else. */
  hasBirthday: boolean;
  /** Saves and closes the form. When it fails, the form stays with an error. */
  onSave: (details: ImportantDateDetails) => Promise<void>;
  /** Deletes it and closes the form. */
  onDelete: () => Promise<void>;
  onClose: () => void;
}

const digits = (text: string) => text.replace(/\D/g, '');

/** Add, edit or delete one Important date (docs/design/screens/17). */
export function ImportantDateForm({
  friend,
  stored,
  hasBirthday,
  onSave,
  onDelete,
  onClose,
}: ImportantDateFormProps) {
  const theme = useTheme();
  const largeText = useLargeText();
  const formats = deviceFormatContext();
  const [initial] = useState<Fields>(() => ({
    kind: stored?.kind ?? (hasBirthday ? 'other' : 'birthday'),
    label: stored?.label ?? '',
    month: stored?.month ?? null,
    day: stored ? String(stored.day) : '',
    year: stored?.year ? String(stored.year) : '',
  }));
  const [fields, setFields] = useState(initial);
  /** Mistakes don't show while the field is being typed in. */
  const [checked, setChecked] = useState({ day: false, year: false });
  /** Whether the text field gets the focus as it appears: not one that was there to edit. */
  const [focusLabel, setFocusLabel] = useState(stored === null);
  const dayInput = useRef<ComponentRef<typeof TextInput>>(null);
  const yearInput = useRef<ComponentRef<typeof TextInput>>(null);

  const { date, problems } = readDate(fields, toLocalDate(new Date()));
  const label = tidyText(fields.label);
  const isBirthday =
    fields.kind === 'birthday' ||
    label.toLocaleLowerCase() === t('dates.birthday').toLocaleLowerCase();
  const isValid = date !== null && (isBirthday || label !== '');
  const hasChanges = (Object.keys(initial) as (keyof Fields)[]).some(
    (field) => fields[field] !== initial[field],
  );
  const { saving, failed, save, removeAfter, close } = useSheetForm({ hasChanges, onClose });

  const change = (changes: Partial<Fields>) => setFields((prev) => ({ ...prev, ...changes }));
  const chooseMonth = (month: number) => {
    change({ month });
    setChecked((prev) => ({ ...prev, day: true }));
    if (fields.day === '') dayInput.current?.focus();
  };

  const dayAndYear = [
    <TextField
      key="day"
      ref={dayInput}
      testID="date-day"
      label={t('dates.day')}
      value={fields.day}
      onChangeText={(text) => {
        change({ day: digits(text) });
        setChecked((prev) => ({ ...prev, day: false }));
      }}
      onLeave={() => setChecked((prev) => ({ ...prev, day: true }))}
      error={checked.day && problems.day ? badDayMessage(problems.day, formats) : undefined}
      multiline={false}
      keyboardType="number-pad"
      maxLength={2}
      onSubmitEditing={() => yearInput.current?.focus()}
    />,
    <TextField
      key="year"
      ref={yearInput}
      testID="date-year"
      label={t('dates.year')}
      value={fields.year}
      onChangeText={(text) => {
        change({ year: digits(text) });
        setChecked({ day: true, year: false });
      }}
      onLeave={() => setChecked((prev) => ({ ...prev, year: true }))}
      error={checked.year && problems.year ? badYearMessage(problems.year) : undefined}
      multiline={false}
      keyboardType="number-pad"
      maxLength={4}
      returnKeyType="done"
      submitBehavior="blurAndSubmit"
    />,
  ];

  return (
    <SafeAreaView
      style={[styles.fill, { backgroundColor: theme.colors.background }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <View style={{ paddingHorizontal: theme.size.screenPadding, gap: theme.space.sm }}>
        <View>
          <ModalHeader
            title={t(stored ? 'dates.editTitle' : 'dates.addTitle')}
            onClose={close}
            action={{
              label: t('common.save'),
              onPress: () => {
                if (!isValid) return;
                const kind = isBirthday ? 'birthday' : 'other';
                save(() => onSave({ ...date, kind, label: isBirthday ? null : label }));
              },
              disabled: !isValid || saving,
              testID: 'date-save',
            }}
          />
          <AppText variant="footnote" color="textSecondary" style={styles.subtitle}>
            {t('dates.subtitle', { name: friend.name })}
          </AppText>
        </View>
        {failed ? <ErrorBanner message={t('dates.error.save')} /> : null}
      </View>
      <KeyboardFrame>
        <FormScrollView>
          <ChipGroup title={t('dates.what')}>
            <ChoiceChip
              testID="date-birthday"
              label={t('dates.birthday')}
              selected={fields.kind === 'birthday'}
              onPress={() => change({ kind: 'birthday' })}
            />
            <ChoiceChip
              testID="date-other"
              label={t('dates.other')}
              selected={fields.kind === 'other'}
              onPress={() => {
                setFocusLabel(true);
                change({ kind: 'other' });
              }}
            />
          </ChipGroup>
          {fields.kind === 'other' ? (
            <TextField
              testID="date-label"
              label={t('dates.other')}
              hideLabel
              value={fields.label}
              onChangeText={(text) => change({ label: text })}
              autoFocus={focusLabel}
              placeholder={t('dates.otherPlaceholder')}
              returnKeyType="done"
              submitBehavior="blurAndSubmit"
            />
          ) : null}
          <ChipGroup title={t('dates.month')}>
            {monthNames(formats).map(({ short, long }, index) => (
              <ChoiceChip
                key={long}
                testID={`date-month-${index + 1}`}
                label={short}
                accessibilityLabel={long}
                selected={fields.month === index + 1}
                onPress={() => chooseMonth(index + 1)}
              />
            ))}
          </ChipGroup>
          {largeText ? dayAndYear : <FieldRow>{dayAndYear}</FieldRow>}
          {date ? <Footnote date={date} friend={friend} /> : null}
          {stored ? (
            <TextButton
              testID="date-delete"
              destructive
              label={t('dates.delete')}
              onPress={() =>
                removeAfter(
                  {
                    title: t('dates.deleteTitle'),
                    message: t('dates.deleteBody'),
                    confirmLabel: t('common.delete'),
                    destructive: true,
                  },
                  onDelete,
                )
              }
            />
          ) : null}
        </FormScrollView>
      </KeyboardFrame>
    </SafeAreaView>
  );
}

/** When the reminder will come, or why it won't. */
function Footnote({
  date,
  friend,
}: {
  date: { readonly month: number; readonly day: number };
  friend: ImportantDateFormProps['friend'];
}) {
  const permission = useReminderPermission();
  if (friend.archived) {
    return (
      <AppText variant="footnote" color="textSecondary">
        {t('dates.previewArchived', { name: friend.name })}
      </AppText>
    );
  }
  if (permission === null) return null;
  return (
    <ReminderNote
      off={permission === 'off'}
      text={dateReminderPreview(date, deviceFormatContext())}
    />
  );
}

/** A single choice with its title. */
function ChipGroup({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.space.sm }}>
      <AppText variant="callout" color="textSecondary">
        {title}
      </AppText>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={title}
        style={[
          styles.chips,
          {
            columnGap: theme.space.sm,
            // So that the areas to tap, taller than the chips, don't overlap.
            rowGap: theme.size.minTapTarget - theme.size.chipHeight,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

function ChoiceChip({
  label,
  accessibilityLabel = label,
  selected,
  onPress,
  testID,
}: {
  label: string;
  accessibilityLabel?: string;
  selected: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Chip
      isRadio
      testID={testID}
      label={label}
      accessibilityLabel={accessibilityLabel}
      selected={selected}
      colors={
        selected
          ? { fill: 'accentSoft', text: 'accentText' }
          : { fill: 'surfaceMuted', text: 'text' }
      }
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  subtitle: { textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
});
