import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LayoutAnimation } from 'react-native';

import { listBriefNotes, setBulletDone } from '@/db/brief';
import { getFriend, unarchiveFriend, type FriendListItem } from '@/db/friends';
import { listRelations, type Relation } from '@/db/relations';
import type { SqlDatabase } from '@/db/tx';
import type { BriefBullet, BriefNote } from '@/domain/brief';
import { motion } from '@/theme/tokens';
import { useReduceMotion } from '@/ui/useReduceMotion';

interface BriefData {
  friend: FriendListItem;
  notes: BriefNote[];
  relations: Relation[];
}

const ignore = () => {};

async function readBrief(db: SqlDatabase, friendId: string): Promise<BriefData | null> {
  const friend = await getFriend(db, friendId);
  return (
    friend && {
      friend,
      notes: await listBriefNotes(db, friendId),
      relations: await listRelations(db, friendId),
    }
  );
}

function withBullet(
  notes: BriefNote[],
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

/**
 * A Friend's Notes for the Brief, reloaded whenever the screen is shown. Ticking shows
 * at once and is saved behind it; if saving fails the item goes back to how it was.
 */
export function useBrief(friendId: string) {
  const db = useSQLiteContext();
  const reduceMotion = useReduceMotion();
  const [data, setData] = useState<BriefData | null>(null);
  const [problem, setProblem] = useState<'failed' | 'notFound' | null>(null);
  /** Just ticked, and still on the open list for a moment. */
  const [lingering, setLingering] = useState<ReadonlySet<string>>(new Set());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  /** Counts ticks and unticks, so a slow read can't bring back an older state. */
  const changes = useRef(0);
  const lastWrite = useRef<Promise<void>>(Promise.resolve());

  const refresh = useCallback(() => {
    const read = async (): Promise<BriefData | null> => {
      const seen = changes.current;
      await lastWrite.current;
      const result = await readBrief(db, friendId);
      return seen === changes.current ? result : read();
    };
    return read().then(
      (result) => {
        setData(result);
        setProblem(result ? null : 'notFound');
      },
      () => setProblem('failed'),
    );
  }, [db, friendId]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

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
  const setDone = async (bulletId: string, done: boolean): Promise<boolean> => {
    const before = data?.notes.flatMap(({ bullets }) => bullets).find(({ id }) => id === bulletId);
    if (!before) return false;
    const doneAt = done ? new Date() : null;
    const show = (at: string | null) =>
      setData((d) => d && { ...d, notes: withBullet(d.notes, bulletId, (b) => withDoneAt(b, at)) });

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

  const unarchive = async (): Promise<boolean> => {
    try {
      await unarchiveFriend(db, friendId);
    } catch {
      return false;
    }
    await refresh();
    return true;
  };

  return { data, problem, lingering, refresh, setDone, unarchive };
}
