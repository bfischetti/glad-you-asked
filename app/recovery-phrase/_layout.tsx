import { getRandomBytes } from 'expo-crypto';
import { Stack, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { generateRecoveryPhrase, pickConfirmationPositions } from '@/domain/recoveryPhrase';
import { t } from '@/i18n';
import { AppCover } from '@/ui/AppCover';
import { confirm } from '@/ui/dialogs';
import { RecoveryPhraseContext } from '@/ui/recoveryPhraseSetup';
import { usePrivateScreen } from '@/ui/usePrivateScreen';

/**
 * Setting up a new Recovery phrase (docs/design/screens/12): show the words, then check three.
 * Both steps share one phrase, which is stored only when the first backup is made with it.
 */
export default function RecoveryPhraseLayout() {
  const router = useRouter();
  const covered = usePrivateScreen();
  const [phrase] = useState(() => generateRecoveryPhrase(getRandomBytes));
  const [positions] = useState(() => pickConfirmationPositions(getRandomBytes));
  /** While the dialog is open, the first backup is made, or after closing. */
  const busy = useRef(false);

  const stop = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const agreed = await confirm({
      title: t('phrase.stop.title'),
      message: t('phrase.stop.body'),
      confirmLabel: t('phrase.stop.confirm'),
      cancelLabel: t('phrase.stop.keep'),
      destructive: true,
    });
    // Closes both steps, also from the second.
    if (agreed) router.dismissTo('/settings/backup/mode');
    else busy.current = false;
  }, [router]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      void stop();
      return true;
    });
    return () => sub.remove();
  }, [stop]);

  const setup = useMemo(
    () => ({
      phrase,
      positions,
      stop: () => void stop(),
      setBusy: (now: boolean) => {
        busy.current = now;
      },
    }),
    [phrase, positions, stop],
  );

  return (
    <RecoveryPhraseContext value={setup}>
      <View style={styles.fill}>
        <Stack screenOptions={{ headerShown: false }} />
        {covered ? <AppCover /> : null}
      </View>
    </RecoveryPhraseContext>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
