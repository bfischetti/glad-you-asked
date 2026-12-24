import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LayoutAnimation } from 'react-native';

import { setBulletDone } from '@/db/brief';
import type { SqlDatabase } from '@/db/tx';
import type { BriefBullet, BriefNote } from '@/domain/brief';
import { t } from '@/i18n';
import { motion } from '@/theme/tokens';
import { haptic } from '@/ui/haptics';
import { useSnackbar } from '@/ui/SnackbarHost';
import { onArchivedChanged } from '@/ui/useArchiveFriend';
import { useReduceMotion } from '@/ui/useReduceMotion';

/** How to read a screen's data, and find and change the Notes in it. Must not change. */
export interface NotesSource<Data> {
  /** Null when what the screen is about no longer exists. */
  readonly read: (db: SqlDatabase, id: string) => Promise<Data | null>;
  readonly notes: (data: Data) => readonly BriefNote[];
  readonly mapNotes: (data: Data, change: (notes: BriefNote[]) => BriefNote[]) => Data;
}

const ignore = () => {};

function withBullet(
  notes: readonly BriefNote[],
  bulletId: string,
  change: (bullet: BriefBullet) => BriefBullet,
): BriefNote[] {
  return notes.map((note) =>
    note.bullets.some(({ id }) => id === bulletId)
      ? { ...note, bullets: note.bullets.map((b) => (b.id === bulletId ? change(b) : b)) }
      : note,
  );
}

/** Open, or Done at `doneAt`. Plain Bullets have no state and stay as they are. */
function withDoneAt(bullet: BriefBullet, doneAt: string | null): BriefBullet {
  if (bullet.kind === null) return bullet;
  return doneAt === null
    ? { ...bullet, state: 'open', doneAt: null }
    : { ...bullet, state: 'done', doneAt };
}

/** Items just ticked stay on the open lists for a moment. */
export function withLingering(
  notes: readonly BriefNote[],
  lingering: ReadonlySet<string>,
): BriefNote[] {
  return notes.map((note) => ({
    ...note,
    bullets: note.bullets.map((bullet) =>
      lingering.has(bullet.id) && bullet.kind !== null
        ? { ...bullet, state: 'open', doneAt: null }
        : bullet,
    ),
  }));
}

/**
 * What a Brief or Combined brief shows, reloaded whenever the screen is shown. Ticking shows
 * at once, with Undo, and is saved behind it; if saving fails the item goes back to how it was.
 */
export function useTickableNotes<Data>(source: NotesSource<Data>, id: string) {
  const db = useSQLiteContext();
  const reduceMotion = useReduceMotion();
  const [data, setData] = useState<Data | null>(null);
  const [problem, setProblem] = useState<'failed' | 'notFound' | null>(null);
  /** Just ticked, and still on the open list for a moment. */
  const [lingering, setLingering] = useState<ReadonlySet<string>>(new Set());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  /** Counts ticks and unticks, so a slow read can't bring back an older state. */
  const changes = useRef(0);
  const lastWrite = useRef<Promise<void>>(Promise.resolve());
  const showSnackbar = useSnackbar();
  /** Hides the latest "Follow-up done · Undo". */
  const hideUndo = useRef(() => {});

  const refresh = useCallback(() => {
    const read = async (): Promise<Data | null> => {
      const seen = changes.current;
      await lastWrite.current;
      const result = await source.read(db, id);
      return seen === changes.current ? result : read();
    };
    return read().then(
      (result) => {
        setData(result);
        setProblem(result ? null : 'notFound');
      },
      () => setProblem('failed'),
    );
  }, [db, source, id]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      return onArchivedChanged(() => void refresh());
    }, [refresh]),
  );

  // Undo belongs to this screen; elsewhere it would be unclear what it undoes.
  useFocusEffect(useCallback(() => () => hideUndo.current(), []));

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const animate = () => {
    if (reduceMotion) return;
    LayoutAnimation.configureNext(
      LayoutAnimation.create(motion.duration.base, 'easeInEaseOut', 'opacity'),
    );
  };

  const stopLingering = (bulletId: string) => {
    clearTimeout(timers.current.get(bulletId));
    timers.current.delete(bulletId);
    setLingering((ids) => new Set([...ids].filter((id) => id !== bulletId)));
  };

  /** Resolves to whether it was saved. */
  const save = async (before: BriefBullet, done: boolean): Promise<boolean> => {
    const bulletId = before.id;
    const doneAt = done ? new Date() : null;
    const show = (at: string | null) =>
      setData(
        (d) =>
          d && source.mapNotes(d, (notes) => withBullet(notes, bulletId, (b) => withDoneAt(b, at))),
      );

    changes.current += 1;
    stopLingering(bulletId);
    if (done) {
      setLingering((ids) => new Set(ids).add(bulletId));
      timers.current.set(
        bulletId,
        setTimeout(() => {
          animate();
          stopLingering(bulletId);
        }, motion.tickLingerMs),
      );
    } else {
      animate();
    }
    show(doneAt?.toISOString() ?? null);

    const write = setBulletDone(db, bulletId, doneAt);
    lastWrite.current = write.catch(ignore);
    try {
      await write;
      return true;
    } catch {
      stopLingering(bulletId);
      show(before.doneAt);
      // The notebook has the last word if there were several quick taps.
      void refresh();
      return false;
    }
  };

  const setDone = async (bulletId: string, done: boolean): Promise<void> => {
    const bullet =
      data &&
      source
        .notes(data)
        .flatMap(({ bullets }) => bullets)
        .find((b) => b.id === bulletId);
    if (!bullet) return;
    haptic('selection');
    if (done) {
      hideUndo.current = showSnackbar(
        t(bullet.kind === 'situation' ? 'snackbar.situationOver' : 'snackbar.followupDone'),
        { label: t('common.undo'), onPress: () => void setDone(bulletId, false) },
      );
    } else {
      // "Follow-up done · Undo" no longer applies.
      hideUndo.current();
    }
    if (!(await save(bullet, done))) showSnackbar(t('snackbar.updateFailed'));
  };

  return { data, problem, lingering, refresh, setDone };
}
