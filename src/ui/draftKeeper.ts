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
  /** The last write, before leaving. Rejects if it fails: then something would be lost. */
  finish: () => Promise<void>;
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
  /** Null to remove the Draft. Undefined when nothing is left to write. */
  let waiting: DraftContent | null | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let paused = false;
  /** Settles with the latest write, whether or not it worked. */
  let written: Promise<void> = Promise.resolve();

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
    if (content === null && id === undefined) return;
    // The same id from now on, also after removing it: that may fail.
    id ??= store.newId();
    const write = content === null ? store.remove(id) : store.keep(id, content);
    const latest: Promise<void> = write.then(
      () => {},
      () => {
        // Tried again with the next change, or when the app goes to the background. Not if
        // something newer is waiting, which may be to remove it, or was already written.
        if (waiting === undefined && written === latest) waiting = content;
      },
    );
    written = latest;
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
    finish: async () => {
      stopTimer();
      // If this one fails, it is waiting again.
      await written;
      if (waiting) {
        id ??= store.newId();
        await store.keep(id, waiting);
        waiting = undefined;
      }
      pause();
    },
    discard: async () => {
      pause();
      if (id !== undefined) await store.remove(id);
    },
    keptId: () => id,
  };
}
