import { Stack, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getRecoveryPhrase, turnOnEncryptedBackups, turnOnPlainBackups } from '@/backup/backups';
import { offeredCloud } from '@/backup/cloud';
import { localBackupTarget } from '@/backup/localBackupTarget';
import { getBackupPlace } from '@/db/cloudBackup';
import { getBackupMode, getLastBackupMode, type BackupMode } from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';
import { t } from '@/i18n';
import { plainCloudBody } from '@/settings/cloudLabels';
import { backupsOnMessage, useTurnOnBackups } from '@/settings/useTurnOnBackups';
import { useTheme } from '@/theme/useTheme';
import { confirm } from '@/ui/dialogs';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { ChoiceRow, Section } from '@/ui/GroupedList';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

/** Names where they will be saved. */
async function plainBody(db: SqlDatabase): Promise<string> {
  const cloud = offeredCloud();
  if (!cloud) return t('backup.plainConfirm.body');
  return (await getBackupPlace(db)) === 'cloud'
    ? plainCloudBody(cloud.place)
    : t('backup.plainConfirm.bodyPhone');
}

const MODES: readonly BackupMode[] = ['encrypted', 'plain'];

/** Settings → Backup → Backup mode: turns backups on, or switches how new ones are written. */
export default function BackupModeScreen() {
  const { colors, size, space } = useTheme();
  const db = useSQLiteContext();
  const router = useRouter();
  const headerOptions = useHeaderOptions();
  /** Null while backups are off. Read once, so nothing moves while a switch closes this. */
  const [current, setCurrent] = useState<BackupMode | null | 'loading' | 'failed'>('loading');
  const [mode, setMode] = useState<BackupMode>('encrypted');
  const read = useCallback(() => {
    Promise.all([getBackupMode(db), getLastBackupMode(db)]).then(
      ([now, last]) => {
        setCurrent(now);
        setMode(now ?? last ?? 'encrypted');
      },
      () => setCurrent('failed'),
    );
  }, [db]);
  useEffect(read, [read]);
  const loaded = current !== 'loading' && current !== 'failed';
  const switching = loaded && current !== null;
  const { state, start, retry } = useTurnOnBackups({
    message: backupsOnMessage(loaded ? current : null, mode),
    // Not one step back: when turning them on, Save to is in between.
    onDone: () => router.dismissTo('/settings/backup'),
  });

  const turnOnPlain = async () => {
    const accepted = await confirm({
      title: t(switching ? 'backup.plainConfirm.switchTitle' : 'backup.plainConfirm.title'),
      message: await plainBody(db),
      confirmLabel: t(switching ? 'backup.plainConfirm.switch' : 'backup.plainConfirm.turnOn'),
    });
    return accepted ? () => turnOnPlainBackups(db, localBackupTarget) : null;
  };

  const turnOnEncrypted = async () => {
    // If it can't be read, a new one is the way on: old words on paper still open old backups.
    const phrase = await getRecoveryPhrase(db).catch(() => null);
    if (phrase !== null) return () => turnOnEncryptedBackups(db, localBackupTarget);
    router.navigate('/recovery-phrase/new');
    return null;
  };

  return (
    <SafeAreaView
      testID="backup-mode-screen"
      edges={['bottom', 'left', 'right']}
      style={[styles.fill, { backgroundColor: colors.background }]}
    >
      <Stack.Screen options={{ ...headerOptions, title: t('backup.modeTitle') }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={styles.fill}>
        {state === 'failed' ? (
          <View style={{ padding: size.screenPadding }}>
            <ErrorBanner message={t('backup.error.make')} onRetry={retry} />
          </View>
        ) : null}
        {current === 'failed' ? (
          <View style={{ padding: size.screenPadding }}>
            <ErrorBanner message={t('home.error.title')} onRetry={read} />
          </View>
        ) : null}
        {loaded ? (
          <Section footers={switching ? [t('backup.modeFooter')] : []}>
            {MODES.map((option) => (
              <ChoiceRow
                key={option}
                testID={`mode-${option}`}
                label={t(`backup.${option}.title`)}
                labelNote={option === 'encrypted' ? t('backup.recommended') : undefined}
                description={t(`backup.${option}.body`)}
                checked={mode === option}
                onPress={() => setMode(option)}
              />
            ))}
          </Section>
        ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: space.lg, paddingVertical: space.sm }}>
        <PrimaryButton
          testID="mode-continue"
          label={t('common.continue')}
          busy={state === 'busy'}
          disabled={!loaded || mode === current}
          onPress={() => void start(mode === 'plain' ? turnOnPlain : turnOnEncrypted)}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
