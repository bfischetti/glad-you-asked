import type { SnapshotHeader } from './snapshot';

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

/**
 * The Snapshots to delete so that only the newest 10 remain. Never `justTaken`, which is one of
 * `snapshots`. Any dated after it come from a time when the phone's clock was wrong, so they go
 * first: otherwise they would push out each new Snapshot until the clock caught up.
 */
export function snapshotsToDelete<T extends { readonly createdAt: Date }>(
  snapshots: readonly T[],
  justTaken: T,
): T[] {
  const misdated = (snapshot: T) => Number(snapshot.createdAt > justTaken.createdAt);
  return snapshots
    .filter((snapshot) => snapshot !== justTaken)
    .sort((a, b) => misdated(a) - misdated(b) || b.createdAt.getTime() - a.createdAt.getTime())
    .slice(SNAPSHOTS_KEPT - 1);
}

/**
 * `glad-you-asked-YYYYMMDD-HHmmss.gyasnap`, in UTC so names sort by age. A second one within the
 * same second gets `-2` at the end, so it doesn't replace the first.
 */
export function snapshotFileName(createdAt: Date, taken: readonly string[] = []): string {
  const [date = '', time = ''] = createdAt.toISOString().split('T');
  const base = `glad-you-asked-${date.replaceAll('-', '')}-${time.slice(0, 8).replaceAll(':', '')}`;
  let name = `${base}.gyasnap`;
  for (let n = 2; taken.includes(name); n++) name = `${base}-${n}.gyasnap`;
  return name;
}

const FILE_NAME =
  /^glad-you-asked-(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)(?:-\d+)?(?:-p([0-9a-f]{8})([en]))?\.gyasnap$/;

/** When a Snapshot was taken, to the second, from its file name. Null for any other file. */
export function snapshotTimeFromName(name: string): Date | null {
  const match = FILE_NAME.exec(name);
  if (!match) return null;
  const [, year, month, day, hours, minutes, seconds] = match;
  const time = new Date(`${year}-${month}-${day}T${hours}:${minutes}:${seconds}.000Z`);
  return Number.isNaN(time.getTime()) ? null : time;
}

/**
 * What a Snapshot is called in the owner's cloud, where several phones keep theirs. `phone` is a
 * random ID for this install, 8 hex digits. The mode is there so that a list can show it without
 * downloading every file.
 */
export const cloudFileName = (name: string, phone: string, mode: SnapshotHeader['mode']): string =>
  name.replace(/\.gyasnap$/, `-p${phone}${mode === 'encrypted' ? 'e' : 'n'}.gyasnap`);

export interface CloudFile {
  /** Which phone made it. */
  readonly phone: string;
  /** Its name on that phone. */
  readonly name: string;
  readonly mode: SnapshotHeader['mode'];
}

/** What a file's name in the cloud says. Null if it isn't such a name. */
export function readCloudFileName(cloudName: string): CloudFile | null {
  const [, , , , , , , phone, mode] = FILE_NAME.exec(cloudName) ?? [];
  if (phone === undefined) return null;
  return {
    phone,
    name: cloudName.replace(`-p${phone}${mode}.gyasnap`, '.gyasnap'),
    mode: mode === 'e' ? 'encrypted' : 'plain',
  };
}
