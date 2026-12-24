import { Stack, useRouter } from 'expo-router';
import { Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SNAPSHOTS_KEPT } from '@/domain/snapshotSchedule';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { backupWhen } from '@/i18n/labels';
import { useBackupState, useStoredBackups } from '@/settings/useBackups';
import { useTheme } from '@/theme/useTheme';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { Section, SettingRow, SwitchRow } from '@/ui/GroupedList';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

/** Settings → Backup (docs/design/screens/11): whether backups are on, and what is stored. */
export default function BackupScreen() {
  const { size, space } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const headerOptions = useHeaderOptions();
  const { value: state, refresh } = useBackupState();
  const stored = useStoredBackups();

  return (
    <>
      <Stack.Screen options={{ ...headerOptions, title: t('backup.title') }} />
      <ScrollView
        testID="backup-screen"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingBottom: space.xl + (Platform.OS === 'ios' ? 0 : insets.bottom),
        }}
      >
        {state === 'failed' ? (
          <View style={{ padding: size.screenPadding }}>
            <ErrorBanner message={t('home.error.title')} onRetry={() => void refresh()} />
          </View>
        ) : (
          <>
            {state?.failedAt ? (
              <View style={{ paddingHorizontal: size.screenPadding, paddingTop: space.lg }}>
                <ErrorBanner
                  message={t('backup.failed', {
                    when: backupWhen(state.failedAt, new Date(), deviceFormatContext(), {
                      inline: true,
                    }),
                  })}
                />
              </View>
            ) : null}
            <Section
              footers={state ? [t(state.mode ? 'backup.autoFooter' : 'backup.offFooter')] : []}
            >
              <SwitchRow
                testID="backup-switch"
                label={t('backup.switch')}
                on={state ? state.mode !== null : null}
                onToggle={() => {
                  // Turning off comes with #37.
                  if (state?.mode === null) router.push('/settings/backup/mode');
                }}
              />
              {state?.mode ? (
                <SettingRow
                  testID="backup-mode"
                  label={t('backup.mode')}
                  value={t(`backup.value.${state.mode}`)}
                />
              ) : null}
            </Section>
          </>
        )}
        {stored && stored !== 'failed' && stored.count > 0 ? (
          <Section footers={[t('backup.keptFooter', { count: SNAPSHOTS_KEPT })]}>
            {stored.lastAt ? (
              <SettingRow
                testID="backup-last"
                label={t('backup.last')}
                value={backupWhen(stored.lastAt, new Date(), deviceFormatContext())}
              />
            ) : null}
            <SettingRow
              testID="backup-count"
              label={t('backup.count')}
              value={String(stored.count)}
            />
          </Section>
        ) : null}
      </ScrollView>
    </>
  );
}
