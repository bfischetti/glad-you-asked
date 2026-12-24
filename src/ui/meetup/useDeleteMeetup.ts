import { useSQLiteContext } from 'expo-sqlite';

import { deleteMeetup, listMeetupNoteFriends } from '@/db/meetups';
import { t } from '@/i18n';
import { confirm } from '@/ui/dialogs';
import { useSnackbar } from '@/ui/SnackbarHost';

/**
 * Deletes a Meetup after asking, saying how many Notes will be kept as Standalone notes.
 * Resolves to whether it was deleted; a failure is reported here.
 */
export function useDeleteMeetup(): (meetupId: string) => Promise<boolean> {
  const db = useSQLiteContext();
  const showSnackbar = useSnackbar();
  return async (meetupId) => {
    try {
      const notes = (await listMeetupNoteFriends(db, meetupId)).length;
      const agreed = await confirm({
        title: t('meetup.deleteTitle'),
        message:
          notes === 0 ? t('meetup.deleteNoNotes') : t('meetup.deleteKeepsNotes', { count: notes }),
        confirmLabel: t('common.delete'),
        destructive: true,
      });
      if (!agreed) return false;
      await deleteMeetup(db, meetupId);
    } catch {
      showSnackbar(t('snackbar.updateFailed'));
      return false;
    }
    showSnackbar(t('snackbar.meetupDeleted'));
    return true;
  };
}
