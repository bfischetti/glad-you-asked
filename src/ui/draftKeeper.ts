import type { DraftContent } from '@/domain/draft';

/** The most typing that is lost if the app is killed. Never written on every key. */
export const KEEP_EVERY_MS = 1000;

interface DraftStore {
  newId: () => string;
  keep: (id: string, content: DraftContent) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
}

export interface DraftKeeper {
  /** Call on every change. Null when there is nothing to keep any more. */
  changed: (content: DraftContent | null) => void;
  /** Writes what is waiting, now. */
  flush: () => void;
  /** Writes nothing more until `resume`, so that a late write can't bring a saved Draft back. */
  pause: () => void;
  resume: () => void;
  /** For good. Resolves once it is gone. */
  discard: () => Promise<void>;
  /** The Draft in the notebook, if there may be one. */
  keptId: () => string | undefined;
}

/**
 * Keeps one Draft up to date while the owner types. It says nothing when that fails: Save does, if
 * it fails too.
 */
export function draftKeeper(store: DraftStore, existingId: string | undefined): DraftKeeper {
  let id = existingId;
  /** Undefined when all of it was written. */
  let waiting: DraftContent | null | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let paused = false;

  const stopTimer = () => {
    clearTimeout(timer);
    timer = undefined;
  };

  const flush = () => {
    if (paused) return;
    stopTimer();
    if (waiting === undefined) return;
    const content = waiting;
    waiting = undefined;
    if (content === null) {
      if (id !== undefined) store.remove(id).catch(() => {});
      id = undefined;
      return;
    }
    id ??= store.newId();
    store.keep(id, content).catch(() => {
      // Tried again with the next change, or when the app goes to the background.
      waiting ??= content;
    });
  };

  const pause = () => {
    paused = true;
    stopTimer();
  };

  return {
    changed: (content) => {
      waiting = content;
      // From the first change, not the last: typing without a pause must be kept too.
      if (!paused) timer ??= setTimeout(flush, KEEP_EVERY_MS);
    },
    flush,
    pause,
    resume: () => {
      paused = false;
      flush();
    },
    discard: async () => {
      pause();
      if (id !== undefined) await store.remove(id);
    },
    keptId: () => id,
  };
}
