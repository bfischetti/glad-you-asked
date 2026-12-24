import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';

import { noteSaved } from '@/backup/noteSaved';
import { getNote, updateNote, type NoteToEdit } from '@/db/notes';
import type { LocalDate } from '@/domain/localDate';
import { t } from '@/i18n';

import { CaptureFrame } from './CaptureFrame';
import { CaptureNote } from './CaptureNote';
import { haptic } from './haptics';
import { ScreenMessage } from './ScreenMessage';
import { SkeletonRows } from './SkeletonRows';
import { useSnackbar } from './SnackbarHost';
import { useDeleteNote } from './useDeleteNote';

type Load = 'loading' | 'failed' | 'notFound' | NoteToEdit;

/** Capture's edit mode: change a saved Note, or delete it. */
export function EditNote({ noteId }: { noteId: string }) {
  const db = useSQLiteContext();
  const router = useRouter();
  const showSnackbar = useSnackbar();
  const deleteNote = useDeleteNote();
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
    getNote(db, noteId).then(
      (note) => setLoad(note ?? 'notFound'),
      () => setLoad('failed'),
    );
  }, [db, noteId]);
  useEffect(read, [read]);

  if (typeof load === 'object') {
    const spokeOn = picked ?? load.spokeOn;
    return (
      <CaptureNote
        friendId={load.friendId}
        editing={{
          bullets: load.bullets,
          onDelete: () => void deleteNote(noteId).then((deleted) => deleted && close()),
        }}
        spokeOn={spokeOn}
        onSpokeOnChange={load.standalone ? setPicked : undefined}
        onSave={async (bullets) => {
          try {
            await updateNote(db, noteId, { spokeOn, bullets });
          } catch (error) {
            haptic('error');
            throw error;
          }
          noteSaved(db);
          haptic('success');
          showSnackbar(t('snackbar.noteSaved'));
          close();
        }}
        onSkip={close}
        onCancel={close}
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
