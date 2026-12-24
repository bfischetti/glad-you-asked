import { Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Meetup } from '@/db/meetups';
import { toLocalDate } from '@/domain/localDate';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { formatTime } from '@/i18n/format';
import { attendeeNames, upcomingDayLabel } from '@/i18n/labels';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { useMenu } from '@/ui/useMenu';

/** From this text size on, the day and time go above the names. */
const STACK_FROM_FONT_SCALE = 1.5;

interface UpcomingRowProps {
  meetup: Meetup;
  now: Date;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

/** An upcoming Meetup on Home: day and time, then who and where. Long-press edits or deletes it. */
export function UpcomingRow({ meetup, now, onPress, onEdit, onDelete }: UpcomingRowProps) {
  const theme = useTheme();
  const stacked = useWindowDimensions().fontScale >= STACK_FROM_FONT_SCALE;
  const ctx = deviceFormatContext();
  const day = upcomingDayLabel(meetup.startsAt, now, ctx);
  const time = formatTime(meetup.startsAt, ctx);
  const names = meetup.friends.map(({ name }) => name);
  const isToday = toLocalDate(meetup.startsAt) === toLocalDate(now);
  const { open, menu } = useMenu(attendeeNames(names), [
    { label: t('home.meetupEdit'), onPress: onEdit },
    { label: t('home.meetupDelete'), destructive: true, onPress: onDelete },
  ]);
  const background = isToday ? theme.colors.accentSoft : theme.colors.surface;

  return (
    <>
      <Pressable
        testID={`upcoming-${meetup.id}`}
        accessibilityRole="button"
        accessibilityLabel={[day, time, attendeeNames(names), meetup.place]
          .filter(Boolean)
          .join(', ')}
        accessibilityActions={[
          { name: 'edit', label: t('home.meetupEdit') },
          { name: 'delete', label: t('home.meetupDelete') },
        ]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === 'edit') onEdit();
          if (nativeEvent.actionName === 'delete') onDelete();
        }}
        onPress={onPress}
        onLongPress={({ nativeEvent }) => open(nativeEvent.pageY)}
        android_ripple={{ color: theme.colors.surfacePressed }}
        style={({ pressed }) => [
          stacked ? null : styles.row,
          {
            minHeight: theme.size.rowMinHeight,
            paddingHorizontal: theme.space.lg,
            paddingVertical: theme.space.md,
            gap: stacked ? theme.space.xs : theme.space.md,
            backgroundColor:
              Platform.OS === 'ios' && pressed ? theme.colors.surfacePressed : background,
          },
        ]}
      >
        <View style={stacked ? null : styles.when}>
          <AppText variant="label">{day}</AppText>
          <AppText variant="callout" color="textSecondary" style={styles.tabular}>
            {time}
          </AppText>
        </View>
        <View style={stacked ? null : styles.grow}>
          <View style={styles.row}>
            <AppText variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
              {names.length > 2
                ? t('home.namesPair', { a: names[0] ?? '', b: names[1] ?? '' })
                : attendeeNames(names)}
            </AppText>
            {names.length > 2 ? (
              // On its own, so long names are cut and the count never is.
              <AppText variant="bodyStrong" style={{ marginLeft: theme.space.xs }}>
                {t('home.namesExtra', { count: names.length - 2 })}
              </AppText>
            ) : null}
          </View>
          {meetup.place ? (
            <View style={[styles.row, { gap: theme.space.xs }]}>
              <Ionicons
                name="location-outline"
                size={theme.size.iconSmall}
                color={theme.colors.textSecondary}
              />
              <AppText
                variant="callout"
                color="textSecondary"
                numberOfLines={1}
                style={styles.shrink}
              >
                {meetup.place}
              </AppText>
            </View>
          ) : null}
        </View>
      </Pressable>
      {menu}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  when: { minWidth: 72, maxWidth: '35%' },
  grow: { flex: 1 },
  shrink: { flexShrink: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
});
