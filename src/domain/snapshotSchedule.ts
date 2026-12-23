/** How many Snapshots are kept; older ones are deleted. */
export const SNAPSHOTS_KEPT = 10;

const MIN_MS_BETWEEN_SNAPSHOTS = 60 * 60 * 1000;

/** Whether saving a Note should take an automatic Snapshot: at most one an hour. */
export function shouldSnapshot({
  lastSnapshotAt,
  now,
}: {
  readonly lastSnapshotAt: Date | null;
  readonly now: Date;
}): boolean {
  if (lastSnapshotAt === null) return true;
  const elapsed = now.getTime() - lastSnapshotAt.getTime();
  // Negative when the phone's clock was ahead and has been corrected. Waiting for it to
  // catch up could stop backups for a long time.
  return elapsed < 0 || elapsed >= MIN_MS_BETWEEN_SNAPSHOTS;
}

/** The Snapshots to delete so that only the newest 10 remain. */
export function snapshotsToDelete<T extends { readonly createdAt: Date }>(
  snapshots: readonly T[],
): T[] {
  return [...snapshots]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(SNAPSHOTS_KEPT);
}

/** `glad-you-asked-YYYYMMDD-HHmmss.gyasnap`, in UTC so names sort by age. */
export function snapshotFileName(createdAt: Date): string {
  const [date = '', time = ''] = createdAt.toISOString().split('T');
  return `glad-you-asked-${date.replaceAll('-', '')}-${time.slice(0, 8).replaceAll(':', '')}.gyasnap`;
}
