import { useSyncExternalStore } from 'react';

import { isEmptyNotebook } from '@/db/notebook';
import { isFirstLaunchDone, markFirstLaunchDone } from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';

/**
 * Whether Home shows the first launch screen: an empty notebook, and the owner hasn't started
 * fresh or restored yet. Known before any screen is drawn, so that Home doesn't flash by.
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

/** On "Start fresh", or after a restore. */
export async function finishFirstLaunch(db: SqlDatabase): Promise<void> {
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
