import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { getNotificationTimings, type NotificationTimings } from '@/db/settings';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { reminderPreview } from '@/i18n/labels';
import { useReminderPermission } from '@/notifications/useReminderPermission';
import { useTheme } from '@/theme/useTheme';
import { DecorativeIcon } from '@/ui/DecorativeIcon';
import { AppText } from '@/ui/AppText';
import { TextButton } from '@/ui/TextButton';

/** When a Meetup's notifications will come, or that they are off. */
export function ReminderPreview({ startsAt, now }: { startsAt: Date; now: Date }) {
  const db = useSQLiteContext();
  const theme = useTheme();
  const permission = useReminderPermission();
  const [timings, setTimings] = useState<NotificationTimings | null>(null);
  useEffect(() => {
    // Only a preview: without the timings the form still works.
    getNotificationTimings(db).then(setTimings, () => {});
  }, [db]);

  if (permission === null || timings === null) return null;
  const off = permission === 'off';
  return (
    <View style={{ gap: theme.space.xs }}>
      <View style={[styles.line, { gap: theme.space.sm }]}>
        <DecorativeIcon
          name={off ? 'notifications-off-outline' : 'notifications-outline'}
          size={theme.size.iconSmall}
          color={theme.colors.textSecondary}
        />
        <AppText variant="footnote" color="textSecondary" style={styles.text}>
          {off
            ? t('meetup.remindersOff')
            : reminderPreview({ startsAt, timings, now }, deviceFormatContext())}
        </AppText>
      </View>
      {off ? (
        <TextButton
          label={t('settings.openPhoneSettings')}
          onPress={() => void Linking.openSettings()}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1 },
});
