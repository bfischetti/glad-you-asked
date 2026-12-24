import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { isPhraseInUse, restoreSnapshot } from '@/backup/backups';
import { offeredCloud, type CloudPlace } from '@/backup/cloud';
import { localBackupTarget } from '@/backup/localBackupTarget';
import {
  checkSnapshot,
  openSnapshot,
  restoreProblem,
  type RestoreProblem,
} from '@/backup/openSnapshot';
import { pickBackupFile } from '@/backup/pickBackupFile';
import { signOutIfUnused } from '@/backup/place';
import { getBackupPlace, type BackupPlace } from '@/db/cloudBackup';
import { isEmptyNotebook } from '@/db/notebook';
import { getBackupMode } from '@/db/settings';
import { asksBeforePlainCloud } from '@/domain/cloudStatus';
import type { NotebookPayload } from '@/domain/notebookPayload';
import {
  parseRecoveryPhrase,
  RecoveryPhraseError,
  type RecoveryPhraseProblem,
} from '@/domain/recoveryPhrase';
import { SnapshotError, type SnapshotHeader } from '@/domain/snapshot';
import { finishFirstLaunch, useIsFirstLaunch } from '@/firstLaunch';
import { t } from '@/i18n';
import { deviceFormatContext } from '@/i18n/device';
import { backupWhen } from '@/i18n/labels';
import { notebookRestored } from '@/notifications/reminders';
import { placeName, plainCloudBody } from '@/settings/cloudLabels';
import { connectOrExplain } from '@/settings/connectOrExplain';
import { chooseBetween, confirm } from '@/ui/dialogs';
import { haptic } from '@/ui/haptics';
import { useSnackbar } from '@/ui/SnackbarHost';

/** Under the words: what is wrong with them, or that they don't open this Snapshot. */
export type PhraseProblem = RecoveryPhraseProblem | { readonly kind: 'wrongPhrase' };

/** What is being opened or restored: a Snapshot on this phone by its name, a file, or by words. */
type Working =
  | { readonly from: 'phone' | 'cloud'; readonly name: string }
  | { readonly from: 'file' | 'phrase' | 'connect' };

const NOW_INLINE = { inline: true } as const;

/**
 * Restoring a Snapshot (docs/design/screens/13): choose one, type its words if it's encrypted,
 * agree to replace the notebook, and restore. The file and the words stay in memory.
 */
export function useRestore() {
  const db = useSQLiteContext();
  const router = useRouter();
  const showSnackbar = useSnackbar();
  const isFirstLaunch = useIsFirstLaunch();
  const [working, setWorking] = useState<Working | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [encrypted, setEncrypted] = useState<{
    file: Uint8Array;
    header: SnapshotHeader;
    fromCloud: boolean;
  } | null>(null);
  /**
   * While a file is opened, a dialog is up or the notebook is replaced, and for good after that.
   * A ref, not state: a second tap can arrive before the spinner shows.
   */
  const locked = useRef(false);

  // Looking isn't choosing: signed in only to look, it signs out again, however this closes.
  useEffect(() => () => void signOutIfUnused(db, localBackupTarget), [db]);

  const explain = (message: string) => {
    haptic('error');
    setProblem(message);
  };
  const fail = (next: RestoreProblem | 'download') => explain(t(`restore.error.${next}`));

  /** `work` resolves to whether it restored, which closes everything. */
  const once = async (work: () => Promise<boolean>) => {
    if (locked.current) return;
    locked.current = true;
    let restored = false;
    try {
      restored = await work();
    } catch {
      fail('failed');
    } finally {
      if (!restored) {
        locked.current = false;
        setWorking(null);
      }
    }
  };

  /** Asks if there is something to lose, then replaces the notebook. */
  const replace = async (
    payload: NotebookPayload,
    { createdAt }: SnapshotHeader,
    phrase: string | null,
    fromCloud: boolean,
  ): Promise<boolean> => {
    const cloud = offeredCloud()?.place;
    const before = {
      mode: await getBackupMode(db),
      toCloud: cloud !== undefined && (await getBackupPlace(db)) === 'cloud',
    };
    // Backups go on where this one came from.
    const toCloud = before.toCloud || fromCloud;
    const restoredMode = phrase === null ? 'plain' : 'encrypted';
    const asks = asksBeforePlainCloud({ restoredMode, toCloud, before });
    const newPlace = cloud && toCloud && !before.toCloud && !asks ? cloud : null;
    if (!(await isEmptyNotebook(db)) && !(await agrees(createdAt, phrase, newPlace))) return false;
    let place: BackupPlace | null = toCloud ? 'cloud' : null;
    if (cloud && asks) {
      const answer = await chooseBetween({
        title: t('restore.plainCloud.title', { place: placeName(cloud) }),
        message: plainCloudBody(cloud),
        first: t('backup.placeConfirm.save'),
        second: t('backup.place.phone'),
      });
      if (answer === null) return false;
      place = answer === 'first' ? 'cloud' : 'phone';
    }
    AccessibilityInfo.announceForAccessibility(t('restore.restoring'));
    const backedUp = await restoreSnapshot(db, localBackupTarget, { payload, phrase, place });
    // The notebook is restored from here on, so nothing below may report a failure.
    await finishFirstLaunch(db).catch(() => {});
    router.dismissTo('/');
    // A new Home, not the one that was the first launch screen: there the large title stays small,
    // as its header came on while this covered it.
    if (isFirstLaunch && Platform.OS === 'ios') router.replace('/');
    haptic('success');
    showSnackbar(
      t(
        !backedUp
          ? 'snackbar.restoredNoBackup'
          : phrase === null
            ? 'snackbar.restoredPlain'
            : 'snackbar.restoredEncrypted',
      ),
    );
    // Tried again each time the app opens.
    notebookRestored(db).catch(() => {});
    return true;
  };

  /** `newPlace` is a cloud that backups would go to from now on. */
  const agrees = async (createdAt: Date, phrase: string | null, newPlace: CloudPlace | null) => {
    const when = backupWhen(createdAt, new Date(), deviceFormatContext(), NOW_INLINE);
    const message = [t('restore.confirm.body', { when })];
    if (phrase === null) {
      if ((await getBackupMode(db)) !== 'plain') message.push(t('restore.confirm.plain'));
    } else if (!(await isPhraseInUse(db, phrase))) {
      message.push(t('restore.confirm.newPhrase'));
    }
    if (newPlace) message.push(t('restore.confirm.cloud', { place: placeName(newPlace) }));
    return confirm({
      title: t('restore.confirm.title'),
      message: message.join(' '),
      confirmLabel: t('restore.confirm.replace'),
      destructive: true,
    });
  };

  const open = async (file: Uint8Array, fromCloud = false): Promise<boolean> => {
    let header: SnapshotHeader;
    let payload: NotebookPayload;
    try {
      header = checkSnapshot(file);
      if (header.mode === 'encrypted') {
        setEncrypted({ file, header, fromCloud });
        router.navigate('/restore/phrase');
        return false;
      }
      payload = openSnapshot(file, null);
    } catch (error) {
      fail(restoreProblem(error));
      return false;
    }
    return replace(payload, header, null, fromCloud);
  };

  /** Null when the owner cancelled or it couldn't be read. */
  const read = async (from: () => Promise<Uint8Array | null>) => {
    try {
      return await from();
    } catch (error) {
      fail(error instanceof SnapshotError ? restoreProblem(error) : 'open');
      return null;
    }
  };

  const chooseStored = (name: string) =>
    void once(async () => {
      setProblem(null);
      setWorking({ from: 'phone', name });
      const file = await read(() => localBackupTarget.download(name));
      return file !== null && open(file);
    });

  const chooseInCloud = (name: string) =>
    void once(async () => {
      setProblem(null);
      setWorking({ from: 'cloud', name });
      let file: Uint8Array;
      try {
        file = await offeredCloud()!.target.download(name);
      } catch {
        fail('download');
        return false;
      }
      return open(file, true);
    });

  /** Signs in, to look for backups there. Calls back once that has worked. */
  const connect = (onConnected: () => void) =>
    void once(async () => {
      setProblem(null);
      setWorking({ from: 'connect' });
      const { connected, problem: why } = await connectOrExplain(db);
      if (why !== null) explain(why);
      if (connected) onConnected();
      return false;
    });

  const chooseFile = () =>
    void once(async () => {
      setProblem(null);
      const file = await read(pickBackupFile);
      if (!file) return false;
      setWorking({ from: 'file' });
      return open(file);
    });

  /** Calls back if the words are the problem. Any other goes to the first screen. */
  const submitPhrase = (typed: string, onProblem: (next: PhraseProblem) => void) =>
    void once(async () => {
      if (!encrypted) return false;
      const { file, header, fromCloud } = encrypted;
      setWorking({ from: 'phrase' });
      let phrase: string;
      let payload: NotebookPayload;
      try {
        phrase = parseRecoveryPhrase(typed);
        payload = openSnapshot(file, phrase);
      } catch (error) {
        if (error instanceof RecoveryPhraseError) onProblem(error.problem);
        else if (error instanceof SnapshotError && error.code === 'WrongPhraseOrCorrupt') {
          onProblem({ kind: 'wrongPhrase' });
        } else {
          router.back();
          fail(restoreProblem(error));
          return false;
        }
        haptic('error');
        return false;
      }
      try {
        if (await replace(payload, header, phrase, fromCloud)) return true;
      } catch {
        fail('failed');
      }
      router.back();
      return false;
    });

  /** One step back, or out from the first. Neither this nor `close` while something is going on. */
  const back = useCallback(() => {
    if (!locked.current) router.back();
  }, [router]);

  /** Leaves from either step, to where it was opened. */
  const close = () => {
    if (!locked.current) router.dismissTo(isFirstLaunch ? '/' : '/settings/backup');
  };

  return {
    working,
    problem,
    encrypted,
    chooseStored,
    chooseInCloud,
    connect,
    chooseFile,
    submitPhrase,
    back,
    close,
  };
}
