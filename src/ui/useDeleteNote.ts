import { useSQLiteContext } from 'expo-sqlite';
import { useRef } from 'react';

import { hasUnfinishedEdit } from '@/db/drafts';
import { deleteNote } from '@/db/notes';
import { t } from '@/i18n';

import { confirm } from './dialogs';
import { useSnackbar } from './SnackbarHost';

/**
 * Deletes a Note after asking. Resolves to whether it was deleted; a failure is reported here.
 * `editing`: from that Note's own editor, where the Draft is what the owner is looking at.
 */
export function useDeleteNote({ editing = false } = {}): (noteId: string) => Promise<boolean> {
  const db = useSQLiteContext();
  const showSnackbar = useSnackbar();
  /** A ref, not state: a second tap can arrive before the dialog covers the button. */
  const asking = useRef(false);
  return async (noteId) => {
    if (asking.current) return false;
    asking.current = true;
    try {
      const losesDraft = !editing && (await hasUnfinishedEdit(db, noteId));
      const agreed = await confirm({
        title: t('brief.note.deleteTitle'),
        message: t(losesDraft ? 'brief.note.deleteBodyDraft' : 'brief.note.deleteBody'),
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
