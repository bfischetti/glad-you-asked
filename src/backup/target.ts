/** A Snapshot as a `BackupTarget` lists it. */
export interface StoredSnapshot {
  readonly name: string;
  /** To the second, from its name. */
  readonly createdAt: Date;
}

/** A place that keeps Snapshots: this phone, and in M3 the owner's cloud account. */
export interface BackupTarget {
  /** Stores a whole file or nothing: a Snapshot cut short must never be listed. */
  upload(name: string, file: Uint8Array, signal?: AbortSignal): Promise<void>;
  /** In any order. Leaves out files that aren't Snapshots. */
  listBackups(): Promise<StoredSnapshot[]>;
  download(name: string): Promise<Uint8Array>;
  delete(name: string): Promise<void>;
}
