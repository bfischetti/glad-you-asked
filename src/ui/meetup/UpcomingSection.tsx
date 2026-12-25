import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { FriendsImportantDate } from '@/db/importantDates';
import type { Meetup } from '@/db/meetups';
import type { ComingDate, Upcoming } from '@/domain/importantDate';
import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { UpcomingDateRow } from '@/ui/dates/UpcomingDateRow';
import { RowSeparator } from '@/ui/FriendRow';
import { TextButton } from '@/ui/TextButton';

import { UpcomingRow } from './UpcomingRow';

/** More than this many fold behind "Show all". */
const SHOWN_FOLDED = 5;

interface UpcomingSectionProps {
  /** Soonest first. */
  items: readonly Upcoming<Meetup, FriendsImportantDate & ComingDate>[];
  now: Date;
  onPlan: () => void;
  onOpen: (meetup: Meetup) => void;
  onOpenDate: (date: FriendsImportantDate) => void;
  onEdit: (meetup: Meetup) => void;
  onDelete: (meetup: Meetup) => void;
}

/** The Meetups and Important dates ahead, at the top of Home. */
export function UpcomingSection({
  items,
  now,
  onPlan,
  onOpen,
  onOpenDate,
  onEdit,
  onDelete,
}: UpcomingSectionProps) {
  const theme = useTheme();
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? items : items.slice(0, SHOWN_FOLDED);
  const dates = items.filter((item) => 'date' in item);
  return (
    <View style={{ paddingHorizontal: theme.size.screenPadding, paddingTop: theme.space.lg }}>
      <View testID="heading-upcoming" style={[styles.heading, { columnGap: theme.space.sm }]}>
        <AppText variant="heading" accessibilityRole="header">
          {t('home.upcoming')}
        </AppText>
        <TextButton
          testID="plan-meetup"
          label={t('home.plan')}
          accessibilityLabel={t('home.planA11y')}
          onPress={onPlan}
        />
      </View>
      <View
        style={[styles.card, { borderRadius: theme.radius.md, borderColor: theme.colors.border }]}
      >
        {shown.map((item, index) => (
          <View key={'date' in item ? item.date.id : item.meetup.id}>
            {index > 0 ? <RowSeparator /> : null}
            {'date' in item ? (
              <UpcomingDateRow
                testID={`upcoming-date-${dates.indexOf(item)}`}
                date={item.date}
                now={now}
                onPress={() => onOpenDate(item.date)}
              />
            ) : (
              <UpcomingRow
                meetup={item.meetup}
                now={now}
                onPress={() => onOpen(item.meetup)}
                onEdit={() => onEdit(item.meetup)}
                onDelete={() => onDelete(item.meetup)}
              />
            )}
          </View>
        ))}
      </View>
      {shown.length < items.length ? (
        <TextButton
          label={t('home.showAllUpcoming', { count: items.length })}
          onPress={() => setShowAll(true)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // With large text the button goes below the title when they don't fit side by side.
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  card: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
});
