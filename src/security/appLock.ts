import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { getAppLock, setAppLock as storeAppLock } from '@/db/settings';
import type { SqlDatabase } from '@/db/tx';

interface AppLockState {
  readonly enabled: boolean;
  readonly locked: boolean;
  /** The app isn't active: it may lock on return. */
  readonly away: boolean;
  /** How many screens are being opened that the lock screen should stay up for. */
  readonly opening: number;
}

let state: AppLockState = { enabled: false, locked: false, away: false, opening: 0 };
const listeners = new Set<() => void>();

function set(change: Partial<AppLockState>): void {
  state = { ...state, ...change };
  [...listeners].forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** iOS starts as `unknown`, which isn't away. */
const isAwayIn = (phone: string | null | undefined) =>
  phone === 'inactive' || phone === 'background';

/** Call when the notebook opens, before any screen is drawn. If it's on, the app starts locked. */
export async function loadAppLock(db: SqlDatabase): Promise<void> {
  const enabled = await getAppLock(db);
  set({ enabled, locked: enabled, away: isAwayIn(AppState.currentState) });
}

/** Authenticate first, both to turn it on and off. */
export async function setAppLock(db: SqlDatabase, enabled: boolean): Promise<void> {
  await storeAppLock(db, enabled);
  set({ enabled });
}

/** Call when the app comes and goes. Locks in the same step, or something could slip in between. */
export function phoneStateChanged(phone: string | null | undefined, locks = false): void {
  set({ away: isAwayIn(phone), locked: state.locked || (locks && state.enabled) });
}

export const lock = () => set({ locked: true });
export const unlock = () => set({ locked: false });
export const isLocked = () => state.locked;

/**
 * Whether the notebook is hidden: locked, or away and maybe about to lock. Nothing may open then,
 * because on iOS a new screen, dialog or sheet goes above the lock screen.
 */
const isCoveredIn = ({ enabled, locked, away }: AppLockState) => locked || (enabled && away);

export const useIsCovered = () => isCoveredIn(useAppLock());

/** Resolves once something may open: right away, unless the notebook is hidden. */
export function whenUncovered(): Promise<void> {
  return new Promise((resolve) => {
    if (!isCoveredIn(state)) return resolve();
    const stop = subscribe(() => {
      if (isCoveredIn(state)) return;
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
