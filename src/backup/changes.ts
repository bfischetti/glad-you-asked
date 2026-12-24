const listeners = new Set<() => void>();

/**
 * Calls back when a Snapshot was taken, copied or failed, and when backups or where they are saved
 * change. Returns the unsubscribe.
 */
export function onBackupsChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const backupsChanged = (): void => listeners.forEach((listener) => listener());
