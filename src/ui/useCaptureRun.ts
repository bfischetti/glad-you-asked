import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef } from 'react';

import { noteSaved } from '@/backup/noteSaved';
import { t } from '@/i18n';
import { notesSavedMessage } from '@/i18n/labels';

import type { CapturedNote } from './CaptureSequence';
import { haptic } from './haptics';
import { useSnackbar } from './SnackbarHost';

/**
 * Saving and closing for a `CaptureSequence`, which says at the end how many Notes were saved.
 * `write` resolves to the Note's id, or null when there was nothing to save.
 */
export function useCaptureRun(
  friends: number,
  write: (note: CapturedNote) => Promise<string | null>,
) {
  const db = useSQLiteContext();
  const router = useRouter();
  const showSnackbar = useSnackbar();
  /** How many Notes were really saved: an empty one isn't. */
  const saved = useRef(0);
  const keptDraft = useRef(false);

  const save = async (note: CapturedNote) => {
    try {
      if ((await write(note)) === null) return;
      saved.current += 1;
      haptic('success');
    } catch (error) {
      haptic('error');
      throw error;
    }
  };

  // Also after cancelling midway: the Notes saved before that stay.
  const close = useCallback(() => {
    const message = notesSavedMessage(saved.current, friends);
    if (message) showSnackbar(message);
    else if (keptDraft.current) showSnackbar(t('snackbar.draftKept'));
    // Not after each one: the backup would miss the Notes that follow for an hour.
    if (saved.current > 0) noteSaved(db);
    router.back();
  }, [db, friends, router, showSnackbar]);

  const draftKept = useCallback(() => {
    keptDraft.current = true;
  }, []);

  return { save, draftKept, close };
}
