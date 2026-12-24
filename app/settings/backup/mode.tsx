import { Stack, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getRecoveryPhrase, turnOnEncryptedBackups, turnOnPlainBackups } from '@/backup/backups';
import { localBackupTarget } from '@/backup/localBackupTarget';
import type { BackupMode } from '@/db/settings';
import { t } from '@/i18n';
import { useTurnOnBackups } from '@/settings/useTurnOnBackups';
import { useTheme } from '@/theme/useTheme';
import { confirm } from '@/ui/dialogs';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { ChoiceRow, Section } from '@/ui/GroupedList';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

const MODES: readonly BackupMode[] = ['encrypted', 'plain'];

/** Settings → Backup → Backup mode: how backups are written. */
export default function BackupModeScreen() {
  const { colors, size, space } = useTheme();
  const db = useSQLiteContext();
  const router = useRouter();
  const headerOptions = useHeaderOptions();
  const [mode, setMode] = useState<BackupMode>('encrypted');
  const { state, start, retry } = useTurnOnBackups(() => router.back());

  const turnOnPlain = async () => {
    const accepted = await confirm({
      title: t('backup.plainConfirm.title'),
      message: t('backup.plainConfirm.body'),
      confirmLabel: t('backup.plainConfirm.turnOn'),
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
        <Section>
          {MODES.map((option) => (
            <ChoiceRow
              key={option}
              testID={`mode-${option}`}
              label={t(`backup.${option}.title`)}
              description={t(`backup.${option}.body`)}
              checked={mode === option}
              onPress={() => setMode(option)}
            />
          ))}
        </Section>
      </ScrollView>
      <View style={{ paddingHorizontal: space.lg, paddingVertical: space.sm }}>
        <PrimaryButton
          testID="mode-continue"
          label={t('common.continue')}
          busy={state === 'busy'}
          onPress={() => void start(mode === 'plain' ? turnOnPlain : turnOnEncrypted)}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
