import { Redirect } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { countWords, RECOVERY_PHRASE_WORDS } from '@/domain/recoveryPhrase';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { backupWhen } from '@/i18n/labels';
import { useRestoreFlow } from '@/restore/restoreContext';
import type { PhraseProblem } from '@/restore/useRestore';
import { useTheme } from '@/theme/useTheme';
import { AppCover } from '@/ui/AppCover';
import { AppText } from '@/ui/AppText';
import { FormScrollView } from '@/ui/FormScrollView';
import { KeyboardFrame } from '@/ui/KeyboardFrame';
import { ModalHeader } from '@/ui/ModalHeader';
import { phraseInput } from '@/ui/phraseInput';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { TextField } from '@/ui/TextField';
import { usePrivateScreen } from '@/ui/usePrivateScreen';

function problemMessage(problem: PhraseProblem): string {
  switch (problem.kind) {
    case 'wordCount':
      return t('restore.error.tooMany', { count: problem.count });
    case 'unknownWord':
      return t('restore.error.unknownWord', { position: problem.position, word: problem.word });
    case 'badChecksum':
      return t('restore.error.checksum');
    case 'wrongPhrase':
      return t('restore.error.wrongPhrase');
  }
}

/** Step 2, for an encrypted backup: its 12 words, in one field so they can be pasted. */
export default function RestorePhraseScreen() {
  const theme = useTheme();
  const covered = usePrivateScreen();
  const { working, encrypted, submitPhrase, back, close } = useRestoreFlow();
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<PhraseProblem | null>(null);
  const count = countWords(typed);

  if (!encrypted) return <Redirect href="/restore" />;
  const when = backupWhen(encrypted.header.createdAt, new Date(), deviceFormatContext(), {
    inline: true,
  });

  return (
    <SafeAreaView
      testID="restore-phrase-screen"
      style={[styles.fill, { backgroundColor: theme.colors.background }]}
    >
      <View style={{ paddingHorizontal: theme.size.screenPadding }}>
        <ModalHeader onBack={back} onClose={close} />
      </View>
      <KeyboardFrame>
        <FormScrollView>
          <AppText variant="title" accessibilityRole="header">
            {t('restore.phraseTitle')}
          </AppText>
          <AppText>{t('restore.phraseBody', { when })}</AppText>
          <TextField
            {...phraseInput}
            testID="restore-phrase"
            label={t('restore.phraseTitle')}
            hideLabel
            lines={4}
            autoFocus
            value={typed}
            onChangeText={(text) => {
              // Return is a space: some people end each word with it.
              setTyped(text.replaceAll('\n', ' '));
              setProblem(null);
            }}
            submitBehavior="newline"
            returnKeyType="default"
            editable={working === null}
            hint={t('restore.phraseCount', { count })}
            error={problem ? problemMessage(problem) : undefined}
          />
        </FormScrollView>
        <View style={{ paddingHorizontal: theme.space.lg, paddingVertical: theme.space.sm }}>
          <PrimaryButton
            testID="restore-continue"
            label={t('common.continue')}
            disabled={count < RECOVERY_PHRASE_WORDS}
            busy={working !== null}
            onPress={() => submitPhrase(typed, setProblem)}
          />
        </View>
      </KeyboardFrame>
      {covered ? <AppCover /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
