import { useSQLiteContext } from 'expo-sqlite';
import { useCallback } from 'react';

import { findDrafts } from '@/db/drafts';
import { getMeetup, type Meetup } from '@/db/meetups';
import { listMeetupNotes, saveMeetupNote, updateNote, type NoteToEdit } from '@/db/notes';
import type { Draft } from '@/domain/draft';
import { toLocalDate } from '@/domain/localDate';

import { CaptureLoad } from './CaptureLoad';
import { CaptureSequence } from './CaptureSequence';
import { useCaptureRun } from './useCaptureRun';
import { useDeleteNote } from './useDeleteNote';

interface Loaded {
  readonly meetup: Meetup;
  /** Whom to ask about, in the order they were added. */
  readonly friendIds: readonly string[];
  readonly notes: readonly NoteToEdit[];
  readonly drafts: readonly Draft[];
}

interface CaptureMeetupProps {
  meetupId: string;
  /** For continuing one Friend's Draft, without the others. */
  onlyFriendId?: string;
}

/** What the owner remembers about each Friend at a Meetup, from the after notification. */
export function CaptureMeetup({ meetupId, onlyFriendId }: CaptureMeetupProps) {
  const db = useSQLiteContext();
  const read = useCallback(async (): Promise<Loaded | null> => {
    const [meetup, notes] = await Promise.all([
      getMeetup(db, meetupId),
      listMeetupNotes(db, meetupId),
    ]);
    if (!meetup) return null;
    const friendIds = meetup.friends
      .map(({ id }) => id)
      .filter((id) => onlyFriendId === undefined || id === onlyFriendId);
    if (friendIds.length === 0) return null;
    const drafts = await findDrafts(
      db,
      friendIds.map((friendId) => {
        const note = notes.find((n) => n.friendId === friendId);
        return note
          ? { friendId, noteId: note.id, meetupId: null }
          : { friendId, noteId: null, meetupId };
      }),
    );
    return { meetup, friendIds, notes, drafts };
  }, [db, meetupId, onlyFriendId]);
  return <CaptureLoad read={read}>{(loaded) => <AttendeeNotes {...loaded} />}</CaptureLoad>;
}

function AttendeeNotes({ meetup, friendIds, notes, drafts }: Loaded) {
  const db = useSQLiteContext();
  const deleteNote = useDeleteNote({ editing: true });
  const spokeOn = toLocalDate(meetup.startsAt);
  const { save, draftKept, close } = useCaptureRun(
    friendIds.length,
    async ({ friendId, bullets, draftId }) => {
      const note = notes.find((n) => n.friendId === friendId);
      if (note) {
        await updateNote(db, note.id, { spokeOn, bullets, draftId });
        return note.id;
      }
      const texts = bullets.map(({ text }) => text);
      return saveMeetupNote(db, { meetupId: meetup.id, friendId, bullets: texts, draftId });
    },
  );

  return (
    <CaptureSequence
      friendIds={friendIds}
      meetupId={meetup.id}
      spokeOn={spokeOn}
      existing={notes}
      drafts={drafts}
      deleteNote={deleteNote}
      saveNote={save}
      onDraftKept={draftKept}
      onClose={close}
    />
  );
}
