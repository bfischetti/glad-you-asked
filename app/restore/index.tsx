import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { backupWhen } from '@/i18n/labels';
import { useRestoreFlow } from '@/restore/restoreContext';
import { useRestorableBackups, type RestorableBackup } from '@/restore/useRestorableBackups';
import { useTheme } from '@/theme/useTheme';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { Section, SettingRow } from '@/ui/GroupedList';
import { ModalHeader } from '@/ui/ModalHeader';
import { SkeletonRows } from '@/ui/SkeletonRows';

const ROW_A11Y = {
  encrypted: 'restore.rowA11yEncrypted',
  plain: 'restore.rowA11yPlain',
} as const;

/** Step 1: a backup on this phone, or any file. */
export default function ChooseBackupScreen() {
  const theme = useTheme();
  const { working, problem, chooseStored, chooseFile, close } = useRestoreFlow();
  const backups = useRestorableBackups();
  const formats = deviceFormatContext();
  const now = new Date();

  const spoken = ({ createdAt, mode }: RestorableBackup) =>
    mode
      ? t(ROW_A11Y[mode], { when: backupWhen(createdAt, now, formats, { inline: true }) })
      : undefined;

  return (
    <SafeAreaView
      testID="restore-screen"
      style={[styles.fill, { backgroundColor: theme.colors.background }]}
    >
      <View style={{ paddingHorizontal: theme.size.screenPadding, gap: theme.space.sm }}>
        <ModalHeader title={t('restore.title')} onClose={close} />
        {problem ? <ErrorBanner message={t(`restore.error.${problem}`)} /> : null}
      </View>
      <ScrollView style={styles.fill} contentContainerStyle={{ paddingBottom: theme.space.xl }}>
        {backups === undefined ? <SkeletonRows /> : null}
        {backups && backups.length > 0 ? (
          <Section title={t('restore.onPhone')}>
            {backups.map((backup, index) => (
              <SettingRow
                key={backup.name}
                testID={`restore-backup-${index}`}
                label={backupWhen(backup.createdAt, now, formats)}
                labelA11y={spoken(backup)}
                value={backup.mode ? t(`backup.value.${backup.mode}`) : undefined}
                opensScreen={false}
                busy={working?.from === 'phone' && working.name === backup.name}
                disabled={working !== null}
                onPress={() => chooseStored(backup.name)}
              />
            ))}
          </Section>
        ) : null}
        <Section footers={[t('restore.fileFooter')]}>
          <SettingRow
            testID="restore-file"
            icon="folder-open-outline"
            label={t('restore.chooseFile')}
            opensScreen={false}
            busy={working?.from === 'file'}
            disabled={working !== null}
            onPress={chooseFile}
          />
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
