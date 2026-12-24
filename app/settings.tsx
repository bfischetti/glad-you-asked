import { nativeApplicationVersion, nativeBuildVersion } from 'expo-application';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { useReminderPermission } from '@/notifications/useReminderPermission';
import { placeName, warningValue } from '@/settings/cloudLabels';
import type { TimingKind } from '@/settings/TimingChoices';
import { TimingDialog } from '@/settings/TimingDialog';
import { useAppLockSwitch } from '@/settings/useAppLockSwitch';
import { useBackupState } from '@/settings/useBackups';
import { useNotificationTimings } from '@/settings/useNotificationTimings';
import { useTheme } from '@/theme/useTheme';
import { Section, SettingRow, SwitchRow } from '@/ui/GroupedList';
import { Snackbar } from '@/ui/Snackbar';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { space } = useTheme();
  const headerOptions = useHeaderOptions({ largeTitle: true });
  const { timings, choose, saveFailed, dismissSaveFailed } = useNotificationTimings();
  const permission = useReminderPermission();
  const { value: backup } = useBackupState();
  const appLock = useAppLockSwitch();
  const inCloud =
    backup && backup !== 'failed' && backup.mode !== null && backup.cloud?.arrivedMode
      ? backup.cloud.place
      : null;
  const aboutFooter = inCloud
    ? t('settings.aboutFooterCloud', { place: placeName(inCloud) })
    : t('settings.aboutFooter');
  const [dialog, setDialog] = useState<TimingKind | null>(null);

  const openPicker = (kind: TimingKind) => {
    if (Platform.OS === 'ios') {
      router.push({ pathname: '/settings/[timing]', params: { timing: kind } });
    } else {
      setDialog(kind);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          ...headerOptions,
          title: t('settings.title'),
          headerBackTitle: t('common.home'),
        }}
      />
      <ScrollView
        testID="settings-screen"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingBottom: space.xl + (Platform.OS === 'ios' ? 0 : insets.bottom),
        }}
      >
        {permission === 'off' ? (
          <Section>
            <SettingRow
              testID="settings-reminders-off"
              icon="notifications-off-outline"
              label={t('settings.remindersOff')}
              value={t('settings.openPhoneSettings')}
              onPress={() => void Linking.openSettings()}
            />
          </Section>
        ) : null}
        <Section title={t('settings.reminders')} footers={[t('settings.remindersFooter')]}>
          <SettingRow
            testID="settings-before"
            label={t('settings.before.title')}
            value={timings && t(`settings.value.${timings.before}`)}
            onPress={() => openPicker('before')}
          />
          <SettingRow
            testID="settings-after"
            label={t('settings.after.title')}
            value={timings && t(`settings.value.${timings.after}`)}
            onPress={() => openPicker('after')}
          />
        </Section>
        <Section title={t('settings.backup')}>
          <SettingRow
            testID="settings-backup"
            label={t('settings.backup')}
            value={
              backup === undefined || backup === 'failed'
                ? null
                : backup.failedAt
                  ? t('backup.value.failed')
                  : ((backup.cloud && warningValue(backup.cloud)) ??
                    t(`backup.value.${backup.mode ?? 'off'}`))
            }
            onPress={() => router.push('/settings/backup')}
          />
        </Section>
        <Section title={t('settings.privacy')} footers={[t('lock.footer')]}>
          <SwitchRow
            testID="app-lock-switch"
            label={t('settings.appLock')}
            on={appLock.on}
            onToggle={() => void appLock.toggle()}
          />
        </Section>
        <Section title={t('settings.about')} footers={[aboutFooter]}>
          <SettingRow
            label={t('settings.version')}
            value={t('settings.versionValue', {
              version: nativeApplicationVersion ?? '',
              build: nativeBuildVersion ?? '',
            })}
          />
        </Section>
      </ScrollView>
      {dialog !== null && (
        <TimingDialog
          kind={dialog}
          timings={timings}
          onChoose={choose}
          onClose={() => setDialog(null)}
        />
      )}
      {(saveFailed || appLock.saveFailed) && (
        <Snackbar
          message={t('snackbar.settingFailed')}
          onHide={() => {
            dismissSaveFailed();
            appLock.dismissSaveFailed();
          }}
        />
      )}
    </>
  );
}
