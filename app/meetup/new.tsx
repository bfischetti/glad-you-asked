import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { createMeetup } from '@/db/meetups';
import { defaultMeetupStart } from '@/domain/meetup';
import { t } from '@/i18n';
import { scheduleReminders } from '@/notifications/reminders';
import { MeetupForm } from '@/ui/meetup/MeetupForm';
import { meetupSavedMessage } from '@/ui/meetup/meetupSavedMessage';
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
        const id = await createMeetup(db, details);
        showSnackbar(meetupSavedMessage(await scheduleReminders(db, id)));
        router.back();
      }}
      onClose={() => router.back()}
    />
  );
}
