import type { FriendsImportantDate } from '@/db/importantDates';
import type { ComingDate } from '@/domain/importantDate';
import { deviceFormatContext } from '@/i18n/device';
import { upcomingDateLabels, upcomingDayLabel } from '@/i18n/labels';
import { AppText } from '@/ui/AppText';
import { UpcomingRowFrame } from '@/ui/meetup/UpcomingRow';

interface UpcomingDateRowProps {
  date: FriendsImportantDate & ComingDate;
  now: Date;
  testID: string;
  onPress: () => void;
}

/** An Important date in Home's Upcoming: "Martín's birthday", "turns 35". */
export function UpcomingDateRow({ date, now, testID, onPress }: UpcomingDateRowProps) {
  const day = upcomingDayLabel(daysAfter(now, date.daysUntil), now, deviceFormatContext(), {
    // At most two weeks ahead, and it wouldn't fit the column.
    neverYear: true,
  });
  const { title, details } = upcomingDateLabels(date);
  return (
    <UpcomingRowFrame
      testID={testID}
      day={day}
      isToday={date.daysUntil === 0}
      accessibilityLabel={[day, title, ...details].join(', ')}
      onPress={onPress}
    >
      {/* "'s birthday" comes last, so that title is never cut. */}
      <AppText variant="bodyStrong" numberOfLines={date.kind === 'birthday' ? undefined : 2}>
        {title}
      </AppText>
      {details.length > 0 ? (
        <AppText variant="callout" color="textSecondary" numberOfLines={2}>
          {details.join(' · ')}
        </AppText>
      ) : null}
    </UpcomingRowFrame>
  );
}

/** Noon, which no change of clocks moves to another day. */
const daysAfter = (now: Date, days: number) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12);
