import { useSQLiteContext } from 'expo-sqlite';
import { useRef } from 'react';

import { deleteNote } from '@/db/notes';
import { t } from '@/i18n';

import { confirm } from './dialogs';
import { useSnackbar } from './SnackbarHost';

/** Deletes a Note after asking. Resolves to whether it was deleted; a failure is reported here. */
export function useDeleteNote(): (noteId: string) => Promise<boolean> {
  const db = useSQLiteContext();
  const showSnackbar = useSnackbar();
  /** A ref, not state: a second tap can arrive before the dialog covers the button. */
  const asking = useRef(false);
  return async (noteId) => {
    if (asking.current) return false;
    asking.current = true;
    try {
      const agreed = await confirm({
        title: t('brief.note.deleteTitle'),
        message: t('brief.note.deleteBody'),
        confirmLabel: t('common.delete'),
        destructive: true,
      });
      if (!agreed) return false;
      await deleteNote(db, noteId);
    } catch {
      showSnackbar(t('snackbar.updateFailed'));
      return false;
    } finally {
      asking.current = false;
    }
    showSnackbar(t('snackbar.noteDeleted'));
    return true;
  };
}
