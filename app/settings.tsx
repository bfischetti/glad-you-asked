import { nativeApplicationVersion, nativeBuildVersion } from 'expo-application';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import type { TimingKind } from '@/settings/TimingChoices';
import { TimingDialog } from '@/settings/TimingDialog';
import { useNotificationTimings } from '@/settings/useNotificationTimings';
import { useTheme } from '@/theme/useTheme';
import { Section, SettingRow } from '@/ui/GroupedList';
import { Snackbar } from '@/ui/Snackbar';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { space } = useTheme();
  const headerOptions = useHeaderOptions();
  const { timings, choose, saveFailed, dismissSaveFailed } = useNotificationTimings();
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
          headerLargeTitleEnabled: true,
        }}
      />
      <ScrollView
        testID="settings-screen"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingBottom: space.xl + (Platform.OS === 'ios' ? 0 : insets.bottom),
        }}
      >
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
          <SettingRow disabled label={t('settings.backup')} value={t('common.comingSoon')} />
        </Section>
        <Section title={t('settings.privacy')}>
          <SettingRow disabled label={t('settings.appLock')} value={t('common.comingSoon')} />
        </Section>
        <Section title={t('settings.about')} footers={[t('settings.aboutFooter')]}>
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
      {saveFailed && <Snackbar message={t('snackbar.settingFailed')} onHide={dismissSaveFailed} />}
    </>
  );
}
