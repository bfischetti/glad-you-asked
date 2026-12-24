import { getRandomBytes } from 'expo-crypto';
import { Stack, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { startWithNewPhrase } from '@/backup/backups';
import { localBackupTarget } from '@/backup/localBackupTarget';
import { generateRecoveryPhrase, pickConfirmationPositions } from '@/domain/recoveryPhrase';
import { t } from '@/i18n';
import { useTurnOnBackups } from '@/settings/useTurnOnBackups';
import { AppCover } from '@/ui/AppCover';
import { confirm } from '@/ui/dialogs';
import { RecoveryPhraseContext } from '@/ui/recoveryPhraseSetup';
import { usePrivateScreen } from '@/ui/usePrivateScreen';

/**
 * Setting up a new Recovery phrase (docs/design/screens/12): show the words, then check three.
 * Both steps share one phrase, which counts only once the first backup is made with it. That
 * happens here and not in step 2, so that it closes the steps whichever is on show by then.
 */
export default function RecoveryPhraseLayout() {
  const db = useSQLiteContext();
  const router = useRouter();
  const covered = usePrivateScreen();
  const [phrase] = useState(() => generateRecoveryPhrase(getRandomBytes));
  const [positions] = useState(() => pickConfirmationPositions(getRandomBytes));
  /** While the dialog is open or the first backup is made, and for good once either closes this. */
  const locked = useRef(false);
  const { state, start, retry } = useTurnOnBackups(() => router.dismissTo('/settings/backup'));

  const stop = useCallback(async () => {
    if (locked.current) return;
    locked.current = true;
    const agreed = await confirm({
      title: t('phrase.stop.title'),
      message: t('phrase.stop.body'),
      confirmLabel: t('phrase.stop.confirm'),
      cancelLabel: t('phrase.stop.keep'),
      destructive: true,
    });
    // Closes both steps, also from the second.
    if (agreed) router.dismissTo('/settings/backup/mode');
    else locked.current = false;
  }, [router]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      void stop();
      return true;
    });
    return () => sub.remove();
  }, [stop]);

  const turnOn = async () => {
    locked.current = true;
    try {
      await startWithNewPhrase(db, localBackupTarget, phrase);
    } catch (error) {
      // Only now: once it has worked, the dialog would say that words in use won't work.
      locked.current = false;
      throw error;
    }
  };

  const setup = {
    phrase,
    positions,
    state,
    turnOn: () => {
      if (!locked.current) void start(async () => turnOn);
    },
    retry: () => {
      if (!locked.current) retry();
    },
    stop: () => void stop(),
  };

  return (
    <RecoveryPhraseContext value={setup}>
      <View style={styles.fill}>
        <Stack screenOptions={{ headerShown: false, gestureEnabled: state !== 'busy' }} />
        {covered ? <AppCover /> : null}
      </View>
    </RecoveryPhraseContext>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
