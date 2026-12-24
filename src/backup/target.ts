/** A Snapshot as a `BackupTarget` lists it. */
export interface StoredSnapshot {
  readonly name: string;
  /** To the second, from its name. */
  readonly createdAt: Date;
}

/** One in a cloud account, which other phones may use too. */
export interface CloudSnapshot extends StoredSnapshot {
  /** Whether this phone made it. */
  readonly own: boolean;
}

/** A place that keeps Snapshots: this phone, and in M3 the owner's cloud account. */
export interface BackupTarget {
  /** Stores a whole file or nothing: a Snapshot cut short must never be listed. */
  upload(name: string, file: Uint8Array): Promise<void>;
  /** In any order. Leaves out files that aren't Snapshots. */
  listBackups(): Promise<StoredSnapshot[]>;
  download(name: string): Promise<Uint8Array>;
  delete(name: string): Promise<void>;
}

/** The owner's cloud account. It lists the Snapshots of all their phones. */
export interface CloudBackupTarget extends BackupTarget {
  listBackups(): Promise<CloudSnapshot[]>;
  /** Only one that this phone made: another phone's may be the last copy of its notebook. */
  delete(name: string): Promise<void>;
}
