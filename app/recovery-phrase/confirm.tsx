import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState, type ComponentRef } from 'react';
import { Platform, ScrollView, StyleSheet, View, type TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { startWithNewPhrase } from '@/backup/backups';
import { localBackupTarget } from '@/backup/localBackupTarget';
import { wrongConfirmationPositions } from '@/domain/recoveryPhrase';
import { t } from '@/i18n';
import { useTurnOnBackups } from '@/settings/useTurnOnBackups';
import { useTheme } from '@/theme/useTheme';
import { AppText } from '@/ui/AppText';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { haptic } from '@/ui/haptics';
import { KeyboardFrame } from '@/ui/KeyboardFrame';
import { ModalHeader } from '@/ui/ModalHeader';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { useRecoveryPhraseSetup } from '@/ui/recoveryPhraseSetup';
import { TextField } from '@/ui/TextField';

/** Step 2: type three of the words, then backups turn on with the new phrase. */
export default function ConfirmPhraseScreen() {
  const theme = useTheme();
  const db = useSQLiteContext();
  const router = useRouter();
  const { phrase, positions, stop, setBusy } = useRecoveryPhraseSetup();
  const [answers, setAnswers] = useState<Readonly<Record<number, string>>>({});
  const [wrong, setWrong] = useState<readonly number[]>([]);
  const fields = useRef(new Map<number, ComponentRef<typeof TextInput> | null>());
  const { state, start, retry } = useTurnOnBackups(() => router.dismissTo('/settings/backup'));
  const complete = positions.every((position) => answers[position]?.trim());

  const submit = () => {
    if (!complete) return;
    const mistakes = wrongConfirmationPositions(phrase, positions, answers);
    setWrong(mistakes);
    if (mistakes[0] !== undefined) {
      haptic('error');
      fields.current.get(mistakes[0])?.focus();
      return;
    }
    void start(async () => async () => {
      setBusy(true);
      try {
        await startWithNewPhrase(db, localBackupTarget, phrase);
      } finally {
        setBusy(false);
      }
    });
  };

  return (
    <SafeAreaView
      testID="phrase-check-screen"
      style={[styles.fill, { backgroundColor: theme.colors.background }]}
    >
      <View style={{ paddingHorizontal: theme.size.screenPadding, gap: theme.space.sm }}>
        <ModalHeader
          onBack={() => {
            if (state !== 'busy') router.back();
          }}
          onClose={stop}
        />
        {state === 'failed' ? (
          <ErrorBanner message={t('backup.error.make')} onRetry={retry} />
        ) : null}
      </View>
      <KeyboardFrame>
        <ScrollView
          style={styles.fill}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: theme.size.screenPadding,
            paddingVertical: theme.space.lg,
            gap: theme.space.lg,
          }}
        >
          <AppText variant="title" accessibilityRole="header">
            {t('phrase.checkTitle')}
          </AppText>
          <AppText>{t('phrase.checkBody')}</AppText>
          {positions.map((position, index) => {
            const next = positions[index + 1];
            return (
              <TextField
                key={position}
                ref={(field) => {
                  fields.current.set(position, field);
                }}
                testID={`phrase-check-${position}`}
                label={t('phrase.word', { position })}
                labelA11y={t('phrase.wordFieldA11y', { position })}
                error={wrong.includes(position) ? t('phrase.wrongWord', { position }) : undefined}
                value={answers[position] ?? ''}
                onChangeText={(text) => {
                  setAnswers((prev) => ({ ...prev, [position]: text }));
                  setWrong((prev) => prev.filter((other) => other !== position));
                }}
                editable={state !== 'busy'}
                multiline={false}
                autoFocus={index === 0}
                autoCapitalize="none"
                autoCorrect={false}
                spellCheck={false}
                autoComplete="off"
                textContentType="none"
                importantForAutofill="no"
                // So the keyboard doesn't suggest the words, or learn them.
                keyboardType={Platform.OS === 'android' ? 'visible-password' : 'default'}
                returnKeyType={next === undefined ? 'done' : 'next'}
                onSubmitEditing={() => {
                  if (next === undefined) submit();
                  else fields.current.get(next)?.focus();
                }}
              />
            );
          })}
        </ScrollView>
        <View style={{ paddingHorizontal: theme.space.lg, paddingVertical: theme.space.sm }}>
          <PrimaryButton
            testID="phrase-confirm"
            label={t('phrase.confirmTurnOn')}
            disabled={!complete}
            busy={state === 'busy'}
            onPress={submit}
          />
        </View>
      </KeyboardFrame>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
