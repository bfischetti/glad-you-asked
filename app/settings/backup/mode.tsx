import { Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { useTurnOnPlainBackups } from '@/settings/useTurnOnPlainBackups';
import { useTheme } from '@/theme/useTheme';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { ChoiceRow, Section } from '@/ui/GroupedList';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

/** Settings → Backup → Backup mode: how backups are written. Encrypted comes with #36. */
export default function BackupModeScreen() {
  const { colors, size, space } = useTheme();
  const headerOptions = useHeaderOptions();
  /** Nothing at first: the less safe mode is never chosen for the owner. */
  const [plain, setPlain] = useState(false);
  const { state, confirmAndTurnOn, retry } = useTurnOnPlainBackups();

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
          <ChoiceRow
            testID="mode-encrypted"
            label={t('backup.encrypted.title')}
            description={t('common.comingSoon')}
            checked={false}
            disabled
            onPress={() => {}}
          />
          <ChoiceRow
            testID="mode-plain"
            label={t('backup.plain.title')}
            description={t('backup.plain.body')}
            checked={plain}
            onPress={() => setPlain(true)}
          />
        </Section>
      </ScrollView>
      <View style={{ paddingHorizontal: space.lg, paddingVertical: space.sm }}>
        <PrimaryButton
          testID="mode-continue"
          label={t('common.continue')}
          disabled={!plain}
          busy={state === 'busy'}
          onPress={() => void confirmAndTurnOn()}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
