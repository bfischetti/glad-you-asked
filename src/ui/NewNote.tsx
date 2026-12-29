import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';

import { noteSaved } from '@/backup/noteSaved';
import { saveStandaloneNote } from '@/db/notes';
import { toLocalDate } from '@/domain/localDate';
import { t } from '@/i18n';

import { CaptureNote } from './CaptureNote';
import { haptic } from './haptics';
import { useSnackbar } from './SnackbarHost';

interface NewNoteProps {
  friendId: string;
  /** Opened from there, which is still underneath. */
  fromWriteAbout: boolean;
}

/** Capture for a new Standalone note about one Friend. */
export function NewNote({ friendId, fromWriteAbout }: NewNoteProps) {
  const db = useSQLiteContext();
  const router = useRouter();
  const showSnackbar = useSnackbar();
  const [spokeOn, setSpokeOn] = useState(() => toLocalDate(new Date()));

  const closed = useRef(false);
  /**
   * After writing, saved or not, past "Write about…" to Home. Otherwise only one step back, so that
   * a tap on the wrong Friend costs nothing. Once: a second tap would close the next screen too.
   */
  const close = (wrote: boolean) => {
    if (closed.current) return;
    closed.current = true;
    if (wrote && fromWriteAbout) router.dismissTo('/');
    else router.back();
  };

  return (
    <CaptureNote
      friendId={friendId}
      spokeOn={spokeOn}
      onSpokeOnChange={setSpokeOn}
      onSave={async (bullets) => {
        let noteId: string | null;
        try {
          const texts = bullets.map(({ text }) => text);
          noteId = await saveStandaloneNote(db, { friendId, spokeOn, bullets: texts });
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
      onCancel={close}
    />
  );
}
