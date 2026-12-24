import { Stack, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getRecoveryPhrase, turnOffBackups } from '@/backup/backups';
import { copyToCloud } from '@/backup/cloudCopy';
import { localBackupTarget } from '@/backup/localBackupTarget';
import { saveToPhoneOnly } from '@/backup/place';
import { SNAPSHOTS_KEPT } from '@/domain/snapshotSchedule';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { backupWhen } from '@/i18n/labels';
import { authenticateOrExplain } from '@/security/authenticateOrExplain';
import { placeName, warningMessage } from '@/settings/cloudLabels';
import { connectOrExplain } from '@/settings/connectOrExplain';
import { setPhraseToShow } from '@/settings/phraseToShow';
import { useBackupState, useStoredBackups } from '@/settings/useBackups';
import { useExportBackup } from '@/settings/useExportBackup';
import { useTheme } from '@/theme/useTheme';
import { confirm } from '@/ui/dialogs';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { Section, SettingRow, SwitchRow } from '@/ui/GroupedList';
import { useSnackbar } from '@/ui/SnackbarHost';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

type BackupState = Exclude<ReturnType<typeof useBackupState>['value'], 'failed' | undefined>;

const DEVICE = Platform.OS === 'ios' ? 'ios' : 'android';

function topFooters({ mode, hasPhrase, cloud }: BackupState): string[] {
  if (mode !== null) return [t('backup.autoFooter')];
  const phraseKept = hasPhrase ? [t('backup.offPhraseKept')] : [];
  if (!cloud?.arrivedMode) return hasPhrase ? phraseKept : [t('backup.offFooter')];
  return [t('backup.offFooterCloud', { place: placeName(cloud.place) }), ...phraseKept];
}

/** What would survive losing the phone, so it goes by what has arrived in the cloud. */
function keptFooters({ mode, cloud }: BackupState): string[] {
  const count = SNAPSHOTS_KEPT;
  if (mode !== null && cloud?.chosen) {
    const place = placeName(cloud.place);
    if (cloud.kept === 'phoneOnly') return [t('backup.keptPhone', { count })];
    if (cloud.kept === 'nothing') return [t('backup.keptCloudNone', { place, count })];
    const kept = cloud.kept === 'stuck' ? 'backup.keptCloudStuck' : 'backup.keptCloud';
    const restoring =
      cloud.arrivedMode === 'encrypted' ? 'backup.keptCloudEncrypted' : 'backup.keptCloudPlain';
    return [`${t(kept, { place, count })} ${t(`${restoring}.${DEVICE}`)}`];
  }
  // "On this phone only" isn't true of all of them, and the footer above says what is.
  if (mode === null && cloud?.arrivedMode) return [];
  const kept = t('backup.keptFooter', { count });
  return [mode === null ? kept : `${kept} ${t('backup.keptFooterExport')}`];
}

const CLOUD_LAST = {
  copying: 'backup.cloudCopying',
  offline: 'backup.cloudOffline',
  none: 'backup.cloudNone',
} as const;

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

  /** Why reconnecting didn't work just now. */
  const [connectProblem, setConnectProblem] = useState<string | null>(null);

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
      await turnOffBackups(db, localBackupTarget);
    } catch {
      showSnackbar(t('snackbar.settingFailed'));
      return;
    }
    showSnackbar(t('snackbar.backupsOff'));
  };

  const disconnect = async () => {
    try {
      const kept = await saveToPhoneOnly(db, localBackupTarget);
      const place = cloud ? placeName(cloud.place) : '';
      const message = t('snackbar.disconnected');
      showSnackbar(kept ? `${message} ${t('snackbar.cloudKept', { place })}` : message);
    } catch {
      showSnackbar(t('snackbar.settingFailed'));
    }
  };

  const reconnect = async () => {
    const { connected, problem } = await connectOrExplain(db);
    setConnectProblem(problem);
    if (connected) void copyToCloud(db, localBackupTarget);
  };

  const viewPhrase = async () => {
    try {
      if (!(await authenticateOrExplain(t('lock.prompt.phrase'), t('lock.noPasscode.phrase')))) {
        return;
      }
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

  const cloud = state && state !== 'failed' ? state.cloud : null;
  const cloudWarning = cloud && warningMessage(cloud);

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
            ) : connectProblem !== null || cloudWarning ? (
              <View style={{ paddingHorizontal: size.screenPadding, paddingTop: space.lg }}>
                <ErrorBanner
                  message={connectProblem ?? cloudWarning ?? ''}
                  onRetry={
                    cloud?.warning === 'accessLost' && cloud.place === 'google'
                      ? () => void once(reconnect)
                      : undefined
                  }
                  retryLabel={t('backup.reconnect')}
                  retryTestID="backup-reconnect"
                />
              </View>
            ) : null}
            <Section footers={state ? topFooters(state) : []}>
              <SwitchRow
                testID="backup-switch"
                label={t('backup.switch')}
                on={state ? state.mode !== null : null}
                onToggle={() => {
                  if (state?.mode !== null) void once(turnOff);
                  else if (cloud && !cloud.decided) router.navigate('/settings/backup/place');
                  else router.navigate('/settings/backup/mode');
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
              {on && cloud ? (
                <SettingRow
                  testID="backup-place"
                  label={t('backup.placeLabel')}
                  value={cloud.chosen ? placeName(cloud.place) : t('backup.place.phone')}
                  onPress={() => router.navigate('/settings/backup/place')}
                />
              ) : null}
            </Section>
          </>
        )}
        {stored && stored !== 'failed' && stored.count > 0 ? (
          <Section footers={state && state !== 'failed' ? keptFooters(state) : []}>
            {stored.lastAt ? (
              <SettingRow
                testID="backup-last"
                label={t('backup.last')}
                value={backupWhen(stored.lastAt, new Date(), deviceFormatContext())}
              />
            ) : null}
            {on && cloud?.chosen ? (
              <SettingRow
                testID="backup-cloud-last"
                label={t('backup.cloudLast', { place: placeName(cloud.place) })}
                value={
                  typeof cloud.last === 'string'
                    ? t(CLOUD_LAST[cloud.last])
                    : backupWhen(cloud.last, new Date(), deviceFormatContext())
                }
              />
            ) : null}
            <SettingRow
              testID="backup-count"
              label={t('backup.count')}
              value={String(stored.count)}
            />
          </Section>
        ) : null}
        {cloud && cloud.account !== null ? (
          <Section title={placeName(cloud.place)}>
            <SettingRow testID="backup-account" label={t('backup.account')} value={cloud.account} />
            <SettingRow
              testID="backup-disconnect"
              label={t('backup.disconnect')}
              opensScreen={false}
              onPress={() => void once(disconnect)}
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
