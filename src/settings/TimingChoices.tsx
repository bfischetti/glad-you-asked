import type { NotificationTimings } from '@/db/settings';
import {
  AFTER_TIMINGS,
  BEFORE_TIMINGS,
  EVENING_CUTOFF_HOUR,
  MORNING_HOUR,
} from '@/domain/notificationTiming';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { formatTime } from '@/i18n/format';
import { ChoiceRow, Rows } from '@/ui/GroupedList';

export type TimingKind = keyof NotificationTimings;

export type ChooseTiming = <K extends TimingKind>(kind: K, timing: NotificationTimings[K]) => void;

/** A wall-clock hour as text. Built and formatted in UTC, so no time zone can shift it. */
const timeAt = (hour: number) =>
  formatTime(new Date(Date.UTC(2026, 0, 1, hour)), { ...deviceFormatContext(), timeZone: 'UTC' });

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
  const time = timeAt(MORNING_HOUR);
  if (kind === 'before') {
    return (
      <Rows>
        {BEFORE_TIMINGS.map((timing) => (
          <ChoiceRow
            key={timing}
            testID={`timing-${timing}`}
            label={t(`settings.before.${timing}`, { time })}
            checked={timings?.before === timing}
            onPress={() => onChoose('before', timing)}
          />
        ))}
      </Rows>
    );
  }
  return (
    <Rows>
      {AFTER_TIMINGS.map((timing) => (
        <ChoiceRow
          key={timing}
          testID={`timing-${timing}`}
          label={t(`settings.after.${timing}`, { time })}
          checked={timings?.after === timing}
          onPress={() => onChoose('after', timing)}
        />
      ))}
    </Rows>
  );
}

/** What to know before choosing: when the time moves, and that planned Meetups don't change. */
export function timingFooters(kind: TimingKind): string[] {
  const morning = timeAt(MORNING_HOUR);
  return [
    kind === 'before'
      ? t('settings.before.helper', { time: morning })
      : t('settings.after.helper', {
          quietStart: timeAt(EVENING_CUTOFF_HOUR),
          quietEnd: morning,
        }),
    t('settings.pickerFooter'),
  ];
}
