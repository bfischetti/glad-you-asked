import { useCallback, useRef, useState } from 'react';

import type { NoteToEdit } from '@/db/notes';
import type { EditedBullet } from '@/domain/capture';
import type { LocalDate } from '@/domain/localDate';

import { CaptureNote } from './CaptureNote';

export interface CapturedNote {
  readonly friendId: string;
  readonly spokeOn: LocalDate;
  readonly bullets: readonly EditedBullet[];
}

interface CaptureSequenceProps {
  /** At least one, in the order their screens open. */
  friendIds: readonly string[];
  initialSpokeOn: LocalDate;
  /** Set for a Meetup, which owns the date: it is then only shown. */
  spokeOnFixed?: boolean;
  /** Notes to edit instead of writing a new one for their Friend. */
  existing?: readonly NoteToEdit[];
  /** Asks, then deletes one of `existing`. Resolves to whether it did. */
  deleteNote?: (noteId: string) => Promise<boolean>;
  /** Writes one Note, before the next Friend's screen opens. */
  saveNote: (note: CapturedNote) => Promise<unknown>;
  /** Called once: after the last Friend, or when the owner cancels. Saved Notes stay. */
  onClose: () => void;
}

/**
 * One Capture screen per Friend, each with Skip. A single Friend gets a plain Capture
 * screen. All share one Spoke on date; changing it applies from that Friend on.
 */
export function CaptureSequence({
  friendIds,
  initialSpokeOn,
  spokeOnFixed = false,
  existing,
  deleteNote,
  saveNote,
  onClose,
}: CaptureSequenceProps) {
  const [index, setIndex] = useState(0);
  const [spokeOn, setSpokeOn] = useState(initialSpokeOn);
  const closed = useRef(false);

  const close = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    onClose();
  }, [onClose]);

  const friendId = friendIds[index];
  if (friendId === undefined) return null;

  const note = existing?.find((n) => n.friendId === friendId);
  const total = friendIds.length;
  const next = () => {
    if (index + 1 < total) setIndex(index + 1);
    else close();
  };

  return (
    <CaptureNote
      key={index}
      friendId={friendId}
      position={total > 1 ? { index: index + 1, total } : undefined}
      editing={
        note && {
          bullets: note.bullets,
          onDelete: () => void deleteNote?.(note.id).then((deleted) => deleted && next()),
        }
      }
      spokeOn={spokeOn}
      onSpokeOnChange={spokeOnFixed ? undefined : setSpokeOn}
      onSave={async (bullets) => {
        await saveNote({ friendId, spokeOn, bullets });
        next();
      }}
      onSkip={next}
      onCancel={close}
    />
  );
}
