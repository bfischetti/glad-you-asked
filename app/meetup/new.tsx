import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { createMeetup } from '@/db/meetups';
import { defaultMeetupStart } from '@/domain/meetup';
import { t } from '@/i18n';
import { MeetupForm } from '@/ui/meetup/MeetupForm';
import { useSnackbar } from '@/ui/SnackbarHost';

/** Plan a meetup (docs/design/screens/07). */
export default function NewMeetupScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const showSnackbar = useSnackbar();
  const [initial] = useState(() => ({
    startsAt: defaultMeetupStart(new Date()),
    place: null,
    friendIds: [],
  }));

  return (
    <MeetupForm
      title={t('meetup.createTitle')}
      saveLabel={t('meetup.save')}
      initial={initial}
      onSave={async (details) => {
        await createMeetup(db, details);
        showSnackbar(t('snackbar.meetupSaved'));
        router.back();
      }}
      onClose={() => router.back()}
    />
  );
}
