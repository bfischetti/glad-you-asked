import { useSyncExternalStore } from 'react';

import { getAppLock, setAppLock as storeAppLock } from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';

interface AppLockState {
  readonly enabled: boolean;
  readonly locked: boolean;
  /** How many screens are being opened that the lock screen should stay up for. */
  readonly opening: number;
}

let state: AppLockState = { enabled: false, locked: false, opening: 0 };
const listeners = new Set<() => void>();

function set(change: Partial<AppLockState>): void {
  state = { ...state, ...change };
  [...listeners].forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Call when the notebook opens, before any screen is drawn. If it's on, the app starts locked. */
export async function loadAppLock(db: SqlDatabase): Promise<void> {
  const enabled = await getAppLock(db);
  set({ enabled, locked: enabled });
}

/** Authenticate first, both to turn it on and off. */
export async function setAppLock(db: SqlDatabase, enabled: boolean): Promise<void> {
  await storeAppLock(db, enabled);
  set({ enabled });
}

export const lock = () => set({ locked: true });
export const unlock = () => set({ locked: false });
export const isLocked = () => state.locked;

/** Resolves once the app isn't locked. */
export function whenUnlocked(): Promise<void> {
  return new Promise((resolve) => {
    if (!state.locked) return resolve();
    const stop = subscribe(() => {
      if (state.locked) return;
      stop();
      resolve();
    });
  });
}

/**
 * Right after unlocking: keeps the lock screen up while another screen opens, so what was there
 * before doesn't flash by. Does nothing if the lock screen isn't up. Returns how to let it go.
 */
export function keepCovered(): () => void {
  set({ opening: state.opening + 1 });
  let done = false;
  return () => {
    if (done) return;
    done = true;
    set({ opening: state.opening - 1 });
  };
}

export function useAppLock(): AppLockState {
  return useSyncExternalStore(subscribe, () => state);
}
