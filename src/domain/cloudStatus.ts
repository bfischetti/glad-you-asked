/** Why the newest Snapshots aren't in the owner's cloud. Null when nothing is known to be wrong. */
export type CloudTrouble = 'accessLost' | 'full' | 'offline' | 'failed' | null;

export interface CloudProgress {
  readonly copying: boolean;
  readonly trouble: CloudTrouble;
  /** When the newest Snapshot that has arrived was made; null if none has. */
  readonly arrivedAt: Date | null;
  /** When the oldest Snapshot was made that is still to arrive; null if none is waiting. */
  readonly waitingSince: Date | null;
}

const BEHIND_AFTER_MS = 3 * 24 * 60 * 60 * 1000;

/** What Settings → Backup says is in the cloud. Only what has arrived counts. */
export function cloudLast({
  copying,
  trouble,
  arrivedAt,
}: CloudProgress): Date | 'copying' | 'offline' | 'none' {
  if (copying) return 'copying';
  return arrivedAt ?? (trouble === 'offline' ? 'offline' : 'none');
}

/** What needs the owner's attention. Being offline doesn't, until it has lasted for 3 days. */
export function cloudWarning(
  { trouble, waitingSince }: CloudProgress,
  now: Date,
): 'accessLost' | 'full' | 'behind' | null {
  if (trouble === 'accessLost' || trouble === 'full') return trouble;
  const behind = waitingSince !== null && now.getTime() - waitingSince.getTime() >= BEHIND_AFTER_MS;
  return behind ? 'behind' : null;
}

/**
 * Whether a restore has to ask before it goes on: it would send Not encrypted Snapshots to the
 * cloud, and the owner hasn't agreed to that yet.
 */
export function asksBeforePlainCloud({
  restoredMode,
  toCloud,
  before,
}: {
  readonly restoredMode: 'plain' | 'encrypted';
  /** Whether new Snapshots would go to the cloud after it. */
  readonly toCloud: boolean;
  readonly before: { readonly mode: 'plain' | 'encrypted' | null; readonly toCloud: boolean };
}): boolean {
  if (restoredMode === 'encrypted' || !toCloud) return false;
  return !(before.mode === 'plain' && before.toCloud);
}
