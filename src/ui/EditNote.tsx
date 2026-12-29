import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';

import { noteSaved } from '@/backup/noteSaved';
import { findDraft } from '@/db/drafts';
import { getNote, updateNote, type NoteToEdit } from '@/db/notes';
import type { Draft } from '@/domain/draft';
import type { LocalDate } from '@/domain/localDate';
import { t } from '@/i18n';

import { CaptureFrame } from './CaptureFrame';
import { CaptureNote } from './CaptureNote';
import { haptic } from './haptics';
import { ScreenMessage } from './ScreenMessage';
import { SkeletonRows } from './SkeletonRows';
import { useSnackbar } from './SnackbarHost';
import { useDeleteNote } from './useDeleteNote';

type Load =
  'loading' | 'failed' | 'notFound' | { readonly note: NoteToEdit; readonly draft: Draft | null };

/** Capture's edit mode: change a saved Note, or delete it. Goes on with an unfinished edit. */
export function EditNote({ noteId }: { noteId: string }) {
  const db = useSQLiteContext();
  const router = useRouter();
  const showSnackbar = useSnackbar();
  const deleteNote = useDeleteNote({ editing: true });
  const [load, setLoad] = useState<Load>('loading');
  /** Null until the owner picks another date. */
  const [picked, setPicked] = useState<LocalDate | null>(null);

  const closed = useRef(false);
  /** Once: a second tap while the screen closes would close the Brief too. */
  const close = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    router.back();
  }, [router]);

  const read = useCallback(() => {
    const readBoth = async (): Promise<Load> => {
      const note = await getNote(db, noteId);
      if (!note) return 'notFound';
      const about = { friendId: note.friendId, noteId, meetupId: null };
      return { note, draft: await findDraft(db, about) };
    };
    readBoth().then(setLoad, () => setLoad('failed'));
  }, [db, noteId]);
  useEffect(read, [read]);

  if (typeof load === 'object') {
    const { note, draft } = load;
    // A Meetup owns its Notes' date.
    const spokeOn = picked ?? (note.standalone ? draft?.spokeOn : null) ?? note.spokeOn;
    return (
      <CaptureNote
        about={{ friendId: note.friendId, noteId, meetupId: null }}
        draft={draft ?? undefined}
        editing={{
          bullets: note.bullets,
          spokeOn: note.spokeOn,
          onDelete: () => void deleteNote(noteId).then((deleted) => deleted && close()),
        }}
        spokeOn={spokeOn}
        onSpokeOnChange={note.standalone ? setPicked : undefined}
        onSave={async (bullets, draftId) => {
          try {
            await updateNote(db, noteId, { spokeOn, bullets, draftId });
          } catch (error) {
            haptic('error');
            throw error;
          }
          noteSaved(db);
          haptic('success');
          showSnackbar(t('snackbar.noteSaved'));
          close();
        }}
        onCancel={(left) => {
          if (left === 'kept') showSnackbar(t('snackbar.draftKept'));
          close();
        }}
      />
    );
  }

  return (
    <CaptureFrame onClose={close}>
      {load === 'loading' ? (
        <SkeletonRows padded={false} />
      ) : load === 'failed' ? (
        <ScreenMessage
          title={t('home.error.title')}
          action={{ label: t('common.tryAgain'), onPress: read }}
        />
      ) : (
        <ScreenMessage
          title={t('capture.notFound')}
          action={{ label: t('common.goHome'), onPress: () => router.dismissTo('/') }}
        />
      )}
    </CaptureFrame>
  );
}
