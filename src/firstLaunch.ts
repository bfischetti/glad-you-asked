import { useSyncExternalStore } from 'react';

import { deleteAllPhrases } from '@/backup/phraseStore';
import { isEmptyNotebook } from '@/db/notebook';
import {
  getPhraseSlot,
  getUnfinishedPhrase,
  isFirstLaunchDone,
  markFirstLaunchDone,
} from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';

/**
 * Whether the welcome screen shows in place of Home: an empty notebook, and the owner hasn't got
 * started yet. Known before any screen is drawn, so that Home doesn't flash by.
 */
let firstLaunch = false;
const listeners = new Set<() => void>();

function set(next: boolean): void {
  firstLaunch = next;
  listeners.forEach((listener) => listener());
}

/** Call when the notebook opens. */
export async function checkFirstLaunch(db: SqlDatabase): Promise<void> {
  if (await isFirstLaunchDone(db)) return set(false);
  if (await isEmptyNotebook(db)) return set(true);
  // From before this screen existed. Marked, or deleting the last Friend would bring it up.
  await markFirstLaunchDone(db);
  set(false);
}

/**
 * The iOS Keychain outlives the app: a Recovery phrase may be left from before it was deleted. Never
 * one this notebook knows of: the welcome screen can come back if the answer couldn't be stored.
 */
async function clearLeftoverPhrase(db: SqlDatabase): Promise<void> {
  if ((await getPhraseSlot(db)) || (await getUnfinishedPhrase(db))) return;
  await deleteAllPhrases();
}

/** On "Get started". */
export async function finishFirstLaunch(db: SqlDatabase): Promise<void> {
  // If this fails, the phrase still can't be used, as no slot is in use.
  await clearLeftoverPhrase(db).catch(() => {});
  set(false);
  await markFirstLaunchDone(db);
}

export function useIsFirstLaunch(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => firstLaunch,
  );
}
