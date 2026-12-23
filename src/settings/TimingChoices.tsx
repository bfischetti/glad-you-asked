import type { NotificationTimings } from '@/db/settings';
import {
  AFTER_TIMINGS,
  BEFORE_TIMINGS,
  EVENING_CUTOFF_HOUR,
  MORNING_HOUR,
} from '@/domain/notificationTiming';
import { t } from '@/i18n';
import { formatHour } from '@/i18n/formatHour';
import { ChoiceRow } from '@/ui/GroupedList';

export type TimingKind = keyof NotificationTimings;

export type ChooseTiming = <K extends TimingKind>(kind: K, timing: NotificationTimings[K]) => void;

/** The options of one timing setting, with the stored one checked. */
export function TimingChoices({
  kind,
  timings,
  onChoose,
}: {
  kind: TimingKind;
  timings: NotificationTimings | null;
  onChoose: ChooseTiming;
}) {
  const time = formatHour(MORNING_HOUR);
  if (kind === 'before') {
    return BEFORE_TIMINGS.map((timing) => (
      <ChoiceRow
        key={timing}
        testID={`timing-${timing}`}
        label={t(`settings.before.${timing}`, { time })}
        checked={timings?.before === timing}
        onPress={() => onChoose('before', timing)}
      />
    ));
  }
  return AFTER_TIMINGS.map((timing) => (
    <ChoiceRow
      key={timing}
      testID={`timing-${timing}`}
      label={t(`settings.after.${timing}`, { time })}
      checked={timings?.after === timing}
      onPress={() => onChoose('after', timing)}
    />
  ));
}

/** What to know before choosing: when the time moves, and that planned Meetups don't change. */
export function timingFooters(kind: TimingKind): string[] {
  const morning = formatHour(MORNING_HOUR);
  return [
    kind === 'before'
      ? t('settings.before.helper', { time: morning })
      : t('settings.after.helper', {
          quietStart: formatHour(EVENING_CUTOFF_HOUR),
          quietEnd: morning,
        }),
    t('settings.pickerFooter'),
  ];
}
