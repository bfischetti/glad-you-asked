import { Linking, StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { DecorativeIcon } from './DecorativeIcon';
import { TextButton } from './TextButton';

/** Below a form: when its reminders will come, or that they are off for the app. */
export function ReminderNote({ text, off }: { text: string; off: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.space.xs }}>
      <View style={[styles.line, { gap: theme.space.sm }]}>
        <DecorativeIcon
          name={off ? 'notifications-off-outline' : 'notifications-outline'}
          size={theme.size.iconSmall}
          color={theme.colors.textSecondary}
        />
        <AppText variant="footnote" color="textSecondary" style={styles.text}>
          {off ? t('meetup.remindersOff') : text}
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
