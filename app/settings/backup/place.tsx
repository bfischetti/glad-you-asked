import { Stack, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { saveToCloudToo } from '@/backup/backups';
import { offeredCloud } from '@/backup/cloud';
import { localBackupTarget } from '@/backup/localBackupTarget';
import { saveToPhoneOnly } from '@/backup/place';
import { getBackupPlace, getCloudAccount, type BackupPlace } from '@/db/cloudBackup';
import { getBackupMode, type BackupMode } from '@/db/settings';
import { t } from '@/i18n';
import { placeName, plainCloudBody } from '@/settings/cloudLabels';
import { connectOrExplain } from '@/settings/connectOrExplain';
import { useTheme } from '@/theme/useTheme';
import { confirm } from '@/ui/dialogs';
import { ErrorBanner } from '@/ui/ErrorBanner';
import { ChoiceRow, Section } from '@/ui/GroupedList';
import { haptic } from '@/ui/haptics';
import { PrimaryButton } from '@/ui/PrimaryButton';
import { useSnackbar } from '@/ui/SnackbarHost';
import { useHeaderOptions } from '@/ui/useHeaderOptions';

interface Before {
  readonly mode: BackupMode | null;
  readonly place: BackupPlace;
  /** Whether this phone has what the cloud needs. */
  readonly usable: boolean;
}

/**
 * Settings → Backup → Save to (docs/design/screens/15): the owner's cloud too, or this phone only.
 * Also the first step of turning backups on, in a build that has a cloud.
 */
export default function BackupPlaceScreen() {
  const { colors, size, space } = useTheme();
  const db = useSQLiteContext();
  const router = useRouter();
  const showSnackbar = useSnackbar();
  const headerOptions = useHeaderOptions();
  const [cloud] = useState(offeredCloud);
  /** Read once, so nothing moves while this closes. */
  const [before, setBefore] = useState<Before | 'loading' | 'failed'>('loading');
  const [choice, setChoice] = useState<BackupPlace>('phone');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** A ref, not state: a second tap can arrive before a dialog or the spinner shows. */
  const started = useRef(false);

  const read = useCallback(() => {
    Promise.all([getBackupMode(db), getBackupPlace(db), cloud?.isUsable() ?? false]).then(
      ([mode, place, usable]) => {
        setBefore({ mode, place: place ?? 'phone', usable });
        // The recommended one, until the owner has said otherwise.
        setChoice(
          usable && (place ?? (mode === null ? 'cloud' : 'phone')) === 'cloud' ? 'cloud' : 'phone',
        );
      },
      () => setBefore('failed'),
    );
  }, [cloud, db]);
  useEffect(read, [read]);
  // iCloud Drive can be turned on in the phone's settings meanwhile.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      cloud?.isUsable().then(
        (usable) => setBefore((now) => (typeof now === 'string' ? now : { ...now, usable })),
        () => {},
      );
    });
    return () => sub.remove();
  }, [cloud]);

  const loaded = before !== 'loading' && before !== 'failed' ? before : null;
  const turningOn = loaded?.mode === null;

  /** Resolves to whether it may go on. */
  const connect = async () => {
    if ((await getCloudAccount(db)) !== null) return true;
    const { connected, problem: why } = await connectOrExplain(db);
    if (why !== null) haptic('error');
    setProblem(why);
    return connected;
  };

  const save = async (mode: BackupMode | null) => {
    if (!cloud) return;
    const place = placeName(cloud.place);
    if (choice === 'cloud') {
      const agreed =
        mode !== 'plain' ||
        (await confirm({
          title: t('backup.placeConfirm.title', { place }),
          message: plainCloudBody(cloud.place),
          confirmLabel: t('backup.placeConfirm.save'),
        }));
      if (!agreed) return;
      setBusy(true);
      if (!(await connect())) return;
      await saveToCloudToo(db, localBackupTarget);
    } else {
      setBusy(true);
      const kept = await saveToPhoneOnly(db, localBackupTarget);
      if (mode !== null) {
        const message = t('snackbar.placePhone');
        showSnackbar(kept ? `${message} ${t('snackbar.cloudKept', { place })}` : message);
      }
    }
    if (mode === null) {
      router.navigate('/settings/backup/mode');
      return;
    }
    if (choice === 'cloud') showSnackbar(t('snackbar.placeCloud', { place }));
    haptic('success');
    router.back();
  };

  const onContinue = async () => {
    if (started.current || !loaded) return;
    started.current = true;
    setProblem(null);
    try {
      await save(loaded.mode);
    } catch {
      showSnackbar(t('snackbar.settingFailed'));
    } finally {
      started.current = false;
      setBusy(false);
    }
  };

  return (
    <SafeAreaView
      testID="backup-place-screen"
      edges={['bottom', 'left', 'right']}
      style={[styles.fill, { backgroundColor: colors.background }]}
    >
      <Stack.Screen options={{ ...headerOptions, title: t('backup.placeLabel') }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={styles.fill}>
        {problem !== null || before === 'failed' ? (
          <View style={{ padding: size.screenPadding }}>
            {problem !== null ? (
              <ErrorBanner message={problem} />
            ) : (
              <ErrorBanner message={t('home.error.title')} onRetry={read} />
            )}
          </View>
        ) : null}
        {loaded && cloud ? (
          <Section footers={cloud.place === 'google' ? [t('backup.place.googleFooter')] : []}>
            <ChoiceRow
              testID="place-cloud"
              label={placeName(cloud.place)}
              labelNote={t('backup.recommended')}
              description={
                loaded.usable
                  ? t(`backup.place.${cloud.place}Body`)
                  : t(
                      cloud.place === 'google'
                        ? 'backup.place.noPlayServices'
                        : 'backup.place.icloudOff',
                    )
              }
              checked={choice === 'cloud'}
              disabled={!loaded.usable || busy}
              onPress={() => setChoice('cloud')}
            />
            <ChoiceRow
              testID="place-phone"
              label={t('backup.place.phone')}
              description={t('backup.place.phoneBody')}
              checked={choice === 'phone'}
              disabled={busy}
              onPress={() => setChoice('phone')}
            />
          </Section>
        ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: space.lg, paddingVertical: space.sm }}>
        <PrimaryButton
          testID="place-continue"
          label={t('common.continue')}
          busy={busy}
          disabled={!loaded || (!turningOn && choice === loaded.place)}
          onPress={() => void onContinue()}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
