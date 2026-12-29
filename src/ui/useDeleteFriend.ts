import { useSQLiteContext } from 'expo-sqlite';
import { useRef } from 'react';

import { countBeforeDelete, deleteFriend } from '@/db/friends';
import { t } from '@/i18n';
import { friendDeleted } from '@/notifications/reminders';

import { confirm } from './dialogs';
import { useSnackbar } from './SnackbarHost';

/**
 * Deletes a Friend for good after asking, saying what goes with them. Resolves to whether
 * they were deleted; a failure is reported here.
 */
export function useDeleteFriend(): (friend: { id: string; name: string }) => Promise<boolean> {
  const db = useSQLiteContext();
  const showSnackbar = useSnackbar();
  /** A ref, not state: a second tap can arrive before the dialog covers the button. */
  const asking = useRef(false);
  return async ({ id, name }) => {
    if (asking.current) return false;
    asking.current = true;
    try {
      const { notes, importantDates, upcomingMeetups, drafts } = await countBeforeDelete(db, id);
      const lines = [
        t(notes + importantDates === 0 ? 'friend.deleteBodyEmpty' : 'friend.deleteBody'),
      ];
      if (upcomingMeetups > 0) lines.push(t('friend.deleteMeetups', { count: upcomingMeetups }));
      if (drafts > 0) lines.push(t('friend.deleteDrafts', { count: drafts }));
      const agreed = await confirm({
        title:
          notes === 0
            ? t('friend.deleteTitleNoNotes', { name })
            : t('friend.deleteTitle', { name, count: notes }),
        message: lines.join('\n'),
        confirmLabel: t('common.delete'),
        destructive: true,
      });
      if (!agreed) return false;
      const meetups = await deleteFriend(db, id);
      // They are gone either way; what fails here is tried again when the app next opens.
      friendDeleted(db, meetups).catch(() => {});
    } catch {
      showSnackbar(t('snackbar.updateFailed'));
      return false;
    } finally {
      asking.current = false;
    }
    showSnackbar(t('snackbar.deleted', { name }));
    return true;
  };
}
