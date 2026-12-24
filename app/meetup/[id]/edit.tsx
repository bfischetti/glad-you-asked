import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getMeetup, updateMeetup, type Meetup } from '@/db/meetups';
import { isUpcoming } from '@/domain/meetup';
import { t } from '@/i18n';
import { useTheme } from '@/theme/useTheme';
import { MeetupForm } from '@/ui/meetup/MeetupForm';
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
    return (
      <MeetupForm
        title={t('meetup.editTitle')}
        saveLabel={t('common.saveChanges')}
        initial={{ ...load, friendIds: load.friends.map((friend) => friend.id) }}
        onSave={async (details) => {
          await updateMeetup(db, id, details);
          showSnackbar(t('snackbar.meetupSaved'));
          router.back();
        }}
        onNotUpcoming={() => setLoad('notUpcoming')}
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
