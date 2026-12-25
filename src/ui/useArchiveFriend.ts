import { useSQLiteContext } from 'expo-sqlite';

import { archiveFriend, unarchiveFriend } from '@/db/friends';
import { t } from '@/i18n';
import { friendUnarchived, refreshDateReminders } from '@/notifications/reminders';

import { useSnackbar } from './SnackbarHost';

type Listener = () => void;
const listeners = new Set<Listener>();

/**
 * Tells a screen on show that a Friend was archived or unarchived. Undo is in the snackbar,
 * above every screen, so the screen below can't know by itself. Returns how to stop.
 */
export function onArchivedChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

interface NamedFriend {
  readonly id: string;
  readonly name: string;
}

/**
 * Archives or unarchives a Friend at once, with Undo in the snackbar. Both resolve to whether
 * it was saved; a failure is reported here.
 */
export function useArchiveFriend() {
  const db = useSQLiteContext();
  const showSnackbar = useSnackbar();

  const save = async (friendId: string, archived: boolean): Promise<boolean> => {
    try {
      await (archived ? archiveFriend(db, friendId) : unarchiveFriend(db, friendId));
    } catch {
      showSnackbar(t('snackbar.updateFailed'));
      return false;
    }
    // Saved either way; what fails here is tried again when the app next opens.
    (archived ? refreshDateReminders(db) : friendUnarchived(db, friendId)).catch(() => {});
    return true;
  };
  const saveAndTell = async (friendId: string, archived: boolean): Promise<boolean> => {
    const saved = await save(friendId, archived);
    if (saved) listeners.forEach((listener) => listener());
    return saved;
  };

  return {
    /** For the Brief, which then closes: it isn't told, or it would change on its way out. */
    archive: async ({ id, name }: NamedFriend): Promise<boolean> => {
      const saved = await save(id, true);
      if (saved) {
        showSnackbar(t('snackbar.archived', { name }), {
          label: t('common.undo'),
          onPress: () => void saveAndTell(id, false),
        });
      }
      return saved;
    },
    unarchive: async ({ id, name }: NamedFriend): Promise<boolean> => {
      const saved = await saveAndTell(id, false);
      if (saved) {
        showSnackbar(t('snackbar.unarchived', { name }), {
          label: t('common.undo'),
          onPress: () => void saveAndTell(id, true),
        });
      }
      return saved;
    },
  };
}
