import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';

import { noteSaved } from '@/backup/noteSaved';
import { findDraft } from '@/db/drafts';
import { saveStandaloneNote } from '@/db/notes';
import type { Draft } from '@/domain/draft';
import { toLocalDate } from '@/domain/localDate';
import { t } from '@/i18n';

import { CaptureLoad } from './CaptureLoad';
import { CaptureNote } from './CaptureNote';
import { haptic } from './haptics';
import { useSnackbar } from './SnackbarHost';

interface NewNoteProps {
  friendId: string;
  /** Opened from there, which is still underneath. */
  fromWriteAbout: boolean;
}

/** Capture for a new Standalone note about one Friend, or for going on with their Draft of one. */
export function NewNote(props: NewNoteProps) {
  const { friendId } = props;
  const db = useSQLiteContext();
  const read = useCallback(
    async () => ({ draft: await findDraft(db, { friendId, noteId: null, meetupId: null }) }),
    [db, friendId],
  );
  return (
    <CaptureLoad read={read}>{({ draft }) => <WriteNote {...props} draft={draft} />}</CaptureLoad>
  );
}

export function WriteNote({
  friendId,
  fromWriteAbout,
  draft,
}: NewNoteProps & { draft: Draft | null }) {
  const db = useSQLiteContext();
  const router = useRouter();
  const showSnackbar = useSnackbar();
  const [spokeOn, setSpokeOn] = useState(() => draft?.spokeOn ?? toLocalDate(new Date()));

  const closed = useRef(false);
  /**
   * After writing, saved, kept or discarded, past "Write about…" to Home. Otherwise only one step
   * back, so that a tap on the wrong Friend costs nothing. Once: a second tap would close the next
   * screen too.
   */
  const close = (wrote: boolean) => {
    if (closed.current) return;
    closed.current = true;
    if (wrote && fromWriteAbout) router.dismissTo('/');
    else router.back();
  };

  return (
    <CaptureNote
      about={{ friendId, noteId: null, meetupId: null }}
      draft={draft ?? undefined}
      spokeOn={spokeOn}
      onSpokeOnChange={setSpokeOn}
      onSave={async (bullets, draftId) => {
        let noteId: string | null;
        try {
          const texts = bullets.map(({ text }) => text);
          noteId = await saveStandaloneNote(db, { friendId, spokeOn, bullets: texts, draftId });
        } catch (error) {
          haptic('error');
          throw error;
        }
        if (noteId !== null) {
          noteSaved(db);
          haptic('success');
          showSnackbar(t('snackbar.noteSaved'));
        }
        close(noteId !== null);
      }}
      onCancel={(left) => {
        if (left === 'kept') showSnackbar(t('snackbar.draftKept'));
        close(left !== 'silently');
      }}
    />
  );
}
