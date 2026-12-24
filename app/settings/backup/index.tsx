import { Stack, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getRecoveryPhrase, turnOffBackups } from '@/backup/backups';
import { SNAPSHOTS_KEPT } from '@/domain/snapshotSchedule';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { backupWhen } from '@/i18n/labels';
import { authenticate, openPasscodeSettings } from '@/security/authenticate';
import { setPhraseToShow } from '@/settings/phraseToShow';
import { useBackupState, useStoredBackups } from '@/settings/useBackups';
import { useExportBackup } from '@/settings/useExportBackup';
import { useTheme } from '@/theme/useTheme';
import { confirm } from '@/ui/dialogs';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { Section, SettingRow, SwitchRow } from '@/ui/GroupedList';
import { useSnackbar } from '@/ui/SnackbarHost';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

function topFooter({ mode, hasPhrase }: { mode: unknown; hasPhrase: boolean }) {
  if (mode !== null) return 'backup.autoFooter';
  return hasPhrase ? 'backup.offPhraseKept' : 'backup.offFooter';
}

/** Settings → Backup (docs/design/screens/11): whether backups are on, and what is stored. */
export default function BackupScreen() {
  const { size, space } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const headerOptions = useHeaderOptions();
  const { value: state, refresh } = useBackupState();
  const stored = useStoredBackups();
  const db = useSQLiteContext();
  const showSnackbar = useSnackbar();
  const { preparing, exportBackup } = useExportBackup();

  /** A ref, not state: a second tap can arrive before a dialog or the next screen shows. */
  const busy = useRef(false);
  const once = async (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await work();
    } finally {
      busy.current = false;
    }
  };

  const turnOff = async () => {
    try {
      await turnOffBackups(db);
    } catch {
      showSnackbar(t('snackbar.settingFailed'));
      return;
    }
    showSnackbar(t('snackbar.backupsOff'));
  };

  const viewPhrase = async () => {
    try {
      const answer = await authenticate(t('lock.prompt.phrase'));
      if (answer === 'noPasscode') {
        const agreed = await confirm({
          title: t('lock.noPasscode.title'),
          message: t('lock.noPasscode.phrase'),
          confirmLabel: t('settings.openPhoneSettings'),
        });
        if (agreed) await openPasscodeSettings();
      }
      if (answer !== 'allowed') return;
      setPhraseToShow(await getRecoveryPhrase(db));
      router.navigate('/settings/backup/phrase');
    } catch {
      // A phrase that can't be read any more takes its row away.
      await refresh();
    }
  };

  const resetPhrase = async () => {
    const agreed = await confirm({
      title: t('phrase.resetConfirm.title'),
      message: t('phrase.resetConfirm.body'),
      confirmLabel: t('phrase.resetConfirm.confirm'),
      destructive: true,
    });
    if (agreed) router.navigate('/recovery-phrase/new');
  };

  const on = state && state !== 'failed' && state.mode !== null ? state : null;
  // After leaving Encrypted, older backups still need the phrase.
  const canView = !!on?.hasPhrase;
  // Also when the phrase can't be read: a new one is the way to get backups going again.
  const canReset = on?.mode === 'encrypted';

  const kept = t('backup.keptFooter', { count: SNAPSHOTS_KEPT });
  const keptFooter = on ? `${kept} ${t('backup.keptFooterExport')}` : kept;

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
            <Section footers={state ? [t(topFooter(state))] : []}>
              <SwitchRow
                testID="backup-switch"
                label={t('backup.switch')}
                on={state ? state.mode !== null : null}
                onToggle={() => {
                  if (state?.mode === null) router.navigate('/settings/backup/mode');
                  else void once(turnOff);
                }}
              />
              {state?.mode ? (
                <SettingRow
                  testID="backup-mode"
                  label={t('backup.mode')}
                  value={t(`backup.value.${state.mode}`)}
                  onPress={() => router.navigate('/settings/backup/mode')}
                />
              ) : null}
            </Section>
          </>
        )}
        {stored && stored !== 'failed' && stored.count > 0 ? (
          <Section footers={[keptFooter]}>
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
        {canView || canReset ? (
          <Section title={t('phrase.section')}>
            {canView ? (
              <SettingRow
                testID="backup-view-phrase"
                label={t('phrase.view')}
                onPress={() => void once(viewPhrase)}
              />
            ) : null}
            {canReset ? (
              <SettingRow
                testID="backup-reset-phrase"
                label={t('phrase.reset')}
                onPress={() => void once(resetPhrase)}
              />
            ) : null}
          </Section>
        ) : null}
        <Section footers={on?.mode === 'plain' ? [t('backup.exportPlainFooter')] : []}>
          {on ? (
            <SettingRow
              testID="backup-export"
              label={t('backup.export')}
              value={preparing ? t('backup.exportPreparing') : undefined}
              opensScreen={false}
              disabled={preparing}
              onPress={() => void exportBackup()}
            />
          ) : null}
          <SettingRow
            testID="backup-restore"
            label={t('backup.restore')}
            onPress={() => router.navigate('/restore')}
          />
        </Section>
      </ScrollView>
    </>
  );
}
