import { useCallback, useRef, useState } from 'react';

import type { NoteToEdit } from '@/db/notes';
import type { EditedBullet } from '@/domain/capture';
import type { Draft } from '@/domain/draft';
import type { LocalDate } from '@/domain/localDate';

import { CaptureNote } from './CaptureNote';

export interface CapturedNote {
  readonly friendId: string;
  readonly bullets: readonly EditedBullet[];
  /** To remove once it is saved. */
  readonly draftId?: string;
}

interface CaptureSequenceProps {
  /** At least one, in the order their screens open. */
  friendIds: readonly string[];
  meetupId: string;
  /** The Meetup's date, which is only shown. */
  spokeOn: LocalDate;
  /** Notes to edit instead of writing a new one for their Friend. */
  existing: readonly NoteToEdit[];
  /** What was typed before and not saved, at most one per Friend. */
  drafts: readonly Draft[];
  /** Asks, then deletes one of `existing`. Resolves to whether it did. */
  deleteNote: (noteId: string) => Promise<boolean>;
  /** Writes one Note, before the next Friend's screen opens. */
  saveNote: (note: CapturedNote) => Promise<unknown>;
  /** The owner left a Note as a Draft, with Skip or Cancel. */
  onDraftKept: () => void;
  /** Called once: after the last Friend, or when the owner cancels. Saved Notes stay. */
  onClose: () => void;
}

/**
 * One Capture screen per Friend at a Meetup, each with Skip. A single Friend gets a plain Capture
 * screen.
 */
export function CaptureSequence({
  friendIds,
  meetupId,
  spokeOn,
  existing,
  drafts,
  deleteNote,
  saveNote,
  onDraftKept,
  onClose,
}: CaptureSequenceProps) {
  const [index, setIndex] = useState(0);
  const closed = useRef(false);

  const close = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    onClose();
  }, [onClose]);

  const friendId = friendIds[index];
  if (friendId === undefined) return null;

  const note = existing.find((n) => n.friendId === friendId);
  const total = friendIds.length;
  const next = () => {
    if (index + 1 < total) setIndex(index + 1);
    else close();
  };

  return (
    <CaptureNote
      key={index}
      about={
        note ? { friendId, noteId: note.id, meetupId: null } : { friendId, noteId: null, meetupId }
      }
      draft={drafts.find((d) => d.friendId === friendId)}
      position={total > 1 ? { index: index + 1, total } : undefined}
      editing={
        note && {
          bullets: note.bullets,
          // The Meetup's, which is what is shown.
          spokeOn,
          onDelete: () => void deleteNote(note.id).then((deleted) => deleted && next()),
        }
      }
      spokeOn={spokeOn}
      onSave={async (bullets, draftId) => {
        await saveNote({ friendId, bullets, draftId });
        next();
      }}
      onSkip={(left) => {
        if (left === 'kept') onDraftKept();
        next();
      }}
      onCancel={(left) => {
        if (left === 'kept') onDraftKept();
        close();
      }}
    />
  );
}
