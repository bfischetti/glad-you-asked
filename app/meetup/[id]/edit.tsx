import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  getMeetup,
  listMeetupNoteFriends,
  updateMeetup,
  type Meetup,
  type MeetupDetails,
} from '@/db/meetups';
import { isUpcoming } from '@/domain/meetup';
import { t } from '@/i18n';
import { scheduleReminders } from '@/notifications/reminders';
import { useTheme } from '@/theme/useTheme';
import { confirm } from '@/ui/dialogs';
import { meetupSavedMessage } from '@/ui/meetup/meetupSavedMessage';
import { MeetupForm } from '@/ui/meetup/MeetupForm';
import { useDeleteMeetup } from '@/ui/meetup/useDeleteMeetup';
import { ScreenMessage } from '@/ui/ScreenMessage';
import { SkeletonRows } from '@/ui/SkeletonRows';
import { useSnackbar } from '@/ui/SnackbarHost';

type Load = 'loading' | 'failed' | 'notUpcoming' | Meetup;

/** Edit an upcoming Meetup (docs/design/screens/07). */
export default function EditMeetupScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useTheme();
  const showSnackbar = useSnackbar();
  const deleteMeetup = useDeleteMeetup();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [load, setLoad] = useState<Load>('loading');

  const read = useCallback(() => {
    getMeetup(db, id).then(
      (meetup) =>
        setLoad(meetup && isUpcoming(meetup.startsAt, new Date()) ? meetup : 'notUpcoming'),
      () => setLoad('failed'),
    );
  }, [db, id]);
  useEffect(read, [read]);

  if (typeof load === 'object') {
    /** Taking out a Friend who has a Note for this Meetup says what happens to the Note. */
    const confirmSave = async ({ friendIds }: MeetupDetails) => {
      const withNote = await listMeetupNoteFriends(db, id);
      const losing = load.friends.filter(
        (friend) => withNote.includes(friend.id) && !friendIds.includes(friend.id),
      );
      const [first] = losing;
      if (!first) return true;
      return confirm({
        title: t('meetup.removeWithNote', { count: losing.length, name: first.name }),
        confirmLabel: t('common.save'),
      });
    };

    return (
      <MeetupForm
        title={t('meetup.editTitle')}
        saveLabel={t('common.saveChanges')}
        initial={{ ...load, friendIds: load.friends.map((friend) => friend.id) }}
        confirmSave={confirmSave}
        onSave={async (details) => {
          await updateMeetup(db, id, details);
          showSnackbar(meetupSavedMessage(await scheduleReminders(db, id)));
          router.back();
        }}
        onNotUpcoming={() => setLoad('notUpcoming')}
        // Not back: that can be the Combined brief of the Meetup that is now gone.
        onDelete={() => void deleteMeetup(id).then((deleted) => deleted && router.dismissTo('/'))}
        onClose={() => router.back()}
      />
    );
  }

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: theme.colors.background }]}>
      {load === 'loading' ? (
        <SkeletonRows />
      ) : load === 'failed' ? (
        <ScreenMessage
          title={t('home.error.title')}
          action={{ label: t('common.tryAgain'), onPress: read }}
        />
      ) : (
        <ScreenMessage
          title={t('meetup.alreadyHappened')}
          action={{ label: t('common.goHome'), onPress: () => router.dismissTo('/') }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
