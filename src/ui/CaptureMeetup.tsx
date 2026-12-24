import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';

import { getMeetup, type Meetup } from '@/db/meetups';
import { listMeetupNotes, saveMeetupNote, updateNote, type NoteToEdit } from '@/db/notes';
import { toLocalDate } from '@/domain/localDate';
import { t } from '@/i18n';

import { CaptureFrame } from './CaptureFrame';
import { CaptureSequence } from './CaptureSequence';
import { ScreenMessage } from './ScreenMessage';
import { SkeletonRows } from './SkeletonRows';
import { useCaptureRun } from './useCaptureRun';
import { useDeleteNote } from './useDeleteNote';

interface Loaded {
  readonly meetup: Meetup;
  readonly notes: readonly NoteToEdit[];
}

/** What the owner remembers about each Friend at a Meetup, from the after notification. */
export function CaptureMeetup({ meetupId }: { meetupId: string }) {
  const db = useSQLiteContext();
  const router = useRouter();
  const [load, setLoad] = useState<'loading' | 'failed' | Loaded>('loading');

  const closed = useRef(false);
  /** Once: a second tap while the screen closes would close the one underneath too. */
  const close = useCallback((leave: () => void) => {
    if (closed.current) return;
    closed.current = true;
    leave();
  }, []);

  const read = useCallback(() => {
    Promise.all([getMeetup(db, meetupId), listMeetupNotes(db, meetupId)]).then(
      ([meetup, notes]) => {
        // Its Capture has a Cancel of its own, which would close the screen underneath.
        if (closed.current) return;
        if (meetup && meetup.friends.length > 0) setLoad({ meetup, notes });
        else close(() => router.dismissTo('/'));
      },
      () => setLoad('failed'),
    );
  }, [close, db, meetupId, router]);
  useEffect(read, [read]);

  if (typeof load === 'object') return <AttendeeNotes {...load} />;
  return (
    <CaptureFrame onClose={() => close(() => router.back())}>
      {load === 'loading' ? (
        <SkeletonRows padded={false} />
      ) : (
        <ScreenMessage
          title={t('home.error.title')}
          action={{ label: t('common.tryAgain'), onPress: read }}
        />
      )}
    </CaptureFrame>
  );
}

function AttendeeNotes({ meetup, notes }: Loaded) {
  const db = useSQLiteContext();
  const deleteNote = useDeleteNote();
  const { save, close } = useCaptureRun(
    meetup.friends.length,
    async ({ friendId, spokeOn, bullets }) => {
      const note = notes.find((n) => n.friendId === friendId);
      if (note) {
        await updateNote(db, note.id, { spokeOn, bullets });
        return note.id;
      }
      const texts = bullets.map(({ text }) => text);
      return saveMeetupNote(db, { meetupId: meetup.id, friendId, bullets: texts });
    },
  );

  return (
    <CaptureSequence
      friendIds={meetup.friends.map(({ id }) => id)}
      initialSpokeOn={toLocalDate(meetup.startsAt)}
      spokeOnFixed
      existing={notes}
      deleteNote={deleteNote}
      saveNote={save}
      onClose={close}
    />
  );
}
