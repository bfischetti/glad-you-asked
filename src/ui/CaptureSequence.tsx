import { useCallback, useRef, useState } from 'react';

import type { LocalDate } from '@/domain/localDate';

import { CaptureNote } from './CaptureNote';

export interface CapturedNote {
  readonly friendId: string;
  readonly spokeOn: LocalDate;
  readonly bullets: readonly string[];
}

interface CaptureSequenceProps {
  /** At least one, in the order their screens open. */
  friendIds: readonly string[];
  initialSpokeOn: LocalDate;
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
      spokeOn={spokeOn}
      onSpokeOnChange={setSpokeOn}
      onSave={async (bullets) => {
        await saveNote({ friendId, spokeOn, bullets: bullets.map(({ text }) => text) });
        next();
      }}
      onSkip={next}
      onCancel={close}
    />
  );
}
