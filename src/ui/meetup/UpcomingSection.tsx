import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Meetup } from '@/db/meetups';
import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { RowSeparator } from '@/ui/FriendRow';
import { TextButton } from '@/ui/TextButton';

import { UpcomingRow } from './UpcomingRow';

/** More than this many fold behind "Show all". */
const SHOWN_FOLDED = 5;

interface UpcomingSectionProps {
  /** Soonest first. */
  meetups: readonly Meetup[];
  now: Date;
  onPlan: () => void;
  onOpen: (meetup: Meetup) => void;
  onEdit: (meetup: Meetup) => void;
  onDelete: (meetup: Meetup) => void;
}

/** The Meetups ahead, at the top of Home. */
export function UpcomingSection({
  meetups,
  now,
  onPlan,
  onOpen,
  onEdit,
  onDelete,
}: UpcomingSectionProps) {
  const theme = useTheme();
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? meetups : meetups.slice(0, SHOWN_FOLDED);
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
        {shown.map((meetup, index) => (
          <View key={meetup.id}>
            {index > 0 ? <RowSeparator /> : null}
            <UpcomingRow
              meetup={meetup}
              now={now}
              onPress={() => onOpen(meetup)}
              onEdit={() => onEdit(meetup)}
              onDelete={() => onDelete(meetup)}
            />
          </View>
        ))}
      </View>
      {shown.length < meetups.length ? (
        <TextButton
          label={t('home.showAllUpcoming', { count: meetups.length })}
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
