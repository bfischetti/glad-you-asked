import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { backupWhen } from '@/i18n/labels';
import { useRestoreFlow } from '@/restore/restoreContext';
import { useCloudBackups, type CloudBackup } from '@/restore/useCloudBackups';
import { useRestorableBackups, type RestorableBackup } from '@/restore/useRestorableBackups';
import { placeName } from '@/settings/cloudLabels';
import { useTheme } from '@/theme/useTheme';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { Rows, Section, SettingRow } from '@/ui/GroupedList';
import { ModalHeader } from '@/ui/ModalHeader';
import { SkeletonRows } from '@/ui/SkeletonRows';

const ROW_A11Y = {
  encrypted: 'restore.rowA11yEncrypted',
  plain: 'restore.rowA11yPlain',
} as const;

/** Step 1: a backup on this phone, or any file. */
export default function ChooseBackupScreen() {
  const theme = useTheme();
  const { working, problem, chooseStored, chooseInCloud, connect, chooseFile, close } =
    useRestoreFlow();
  const cloud = useCloudBackups();
  const backups = useRestorableBackups();
  // One that is in both places is listed once, on this phone: that is faster and works offline.
  const others =
    cloud && Array.isArray(cloud.found)
      ? (cloud.found as readonly CloudBackup[]).filter(
          ({ ownName }) => !backups?.some(({ name }) => name === ownName),
        )
      : [];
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
        {problem ? <ErrorBanner message={problem} /> : null}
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
        {cloud && backups ? (
          <Section title={placeName(cloud.place)}>
            {cloud.found === 'connect' ? (
              <SettingRow
                testID="restore-cloud-connect"
                label={t('restore.cloudConnect')}
                opensScreen={false}
                busy={working?.from === 'connect'}
                disabled={working !== null}
                onPress={() => connect(cloud.look)}
              />
            ) : cloud.found === 'off' ? (
              <SettingRow label={t('restore.cloudIcloudOff')} />
            ) : cloud.found === 'looking' ? (
              <SettingRow
                label={t('restore.cloudLooking', { place: placeName(cloud.place) })}
                busy
              />
            ) : cloud.found === 'failed' ? (
              <Rows>
                <SettingRow label={t('restore.cloudFailed', { place: placeName(cloud.place) })} />
                <SettingRow
                  testID="restore-cloud-retry"
                  label={t('restore.cloudRetry')}
                  opensScreen={false}
                  disabled={working !== null}
                  onPress={cloud.look}
                />
              </Rows>
            ) : others.length === 0 ? (
              <SettingRow
                label={t(backups.length > 0 ? 'restore.cloudNoOthers' : 'restore.cloudNone', {
                  place: placeName(cloud.place),
                })}
              />
            ) : (
              others.map((backup, index) => (
                <SettingRow
                  key={backup.name}
                  testID={`restore-cloud-${index}`}
                  label={backupWhen(backup.createdAt, now, formats)}
                  labelA11y={spoken(backup)}
                  value={backup.mode ? t(`backup.value.${backup.mode}`) : undefined}
                  opensScreen={false}
                  busy={working?.from === 'cloud' && working.name === backup.name}
                  disabled={working !== null}
                  onPress={() => chooseInCloud(backup.name)}
                />
              ))
            )}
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
