# iCloud Drive through a small native module of our own

The iPhone app keeps Snapshots in its own iCloud container (`ICloudBackupTarget`, #45). Expo has no API for that, so it takes a community module or a native module of ours. We write our own, `modules/icloud-backups`, because the best community module has an unresolved crash report on our versions, in the code we would run after every Snapshot, and because it can't tell us that a file never reached iCloud. The one that can, `react-native-cloud-store`, still uses the old bridge and had its last release in April 2024.

This comes from reading documentation and source code in December 2026. **Nothing has run on a device yet:** that needs the owner's Apple team (#42). See "Still to verify".

## What was compared

| | [`react-native-cloud-storage`](https://github.com/kuatsu/react-native-cloud-storage) 3.3.0 | [`@oleg_svetlichnyi/expo-icloud-storage`](https://github.com/o-svetlichnyi/expo-icloud-storage) 1.1.3 | [`react-native-cloud-store`](https://github.com/XHMM/react-native-cloud-store) 0.12.0 | Our own Expo module |
| --- | --- | --- | --- | --- |
| Expo SDK 58, New Architecture | Yes: New Architecture only since 3.0 | Expo module, SDK 53 or later | Old bridge module, built against RN 0.69 | Yes, like our two others |
| Config plugin for the entitlements | Yes | Yes | Yes | Ours to write |
| Write, list, read, delete | Yes, also as bytes | Yes, by file path only | Yes | Only what `BackupTarget` needs |
| Lists files another phone made | Yes, with a metadata query | No: only reads the folder on the phone | No: only reads the folder on the phone | Yes, with a metadata query |
| Signed out of iCloud | `isCloudAvailable()` | `isICloudAvailableAsync()` | `isICloudAvailable()` | `isAvailable()` |
| iCloud full | Not reported: the write succeeds | Only written to the native log | Reported per file | Reported per file |
| Shown in the Files app | Can be hidden (`AppData` scope) | Hidden by default | Its plugin makes `Documents` public | Hidden |
| Last release | October 2026 | April 2026 | April 2024 | |
| Downloads a month | 49,000 | 2,000 | 22,000 | |
| Licence | MIT | MIT | MIT | |

Left out: `expo-icloud-storage` 0.1.1, which only wraps iCloud's key-value store (1 MB in all), and `react-native-cloud-fs` and `react-native-icloudstore`, last released in 2022 and 2017.

## Why not `react-native-cloud-storage`

It is good, active and close to what we need, and it would be the pick without these two problems:

- **It may crash the app.** [Issue #109](https://github.com/kuatsu/react-native-cloud-storage/issues/109) reports native crashes in production on Expo SDK 58 and RN 0.88, in the metadata query that lists files. Reported on 3.2.0, and 3.3.0 has the same code. The maintainer couldn't reproduce it, notes that Apple allows what the code does, and the issue was closed for lack of information. We would list after every Snapshot, to keep only 10. The reporter's workaround is 3.1.0, which only reads the folder on the phone, and so may miss Snapshots made on another phone: the ones a restore needs most.
- **It can't say that a Snapshot isn't in iCloud.** Writing to iCloud Drive only writes to the phone, and the system uploads later. With iCloud full, the write succeeds and nothing is uploaded. The owner would see a recent backup that would be gone with the phone.

## The module

About 100 lines of Swift; a draft of the file handling type-checks against the iOS SDK. Its whole API:

```ts
interface ICloudBackups {
  /** Whether someone is signed in to iCloud, with iCloud Drive on. */
  isAvailable(): boolean;
  /** The whole file or nothing. Resolves when it is on this phone; iCloud uploads it later. */
  write(name: string, file: Uint8Array): Promise<void>;
  /** Also the files another phone made. Rejects if iCloud doesn't answer in time. */
  list(): Promise<{ name: string; isUploaded: boolean; uploadError?: 'full' | 'offline' | 'failed' }[]>;
  /** Downloads the file first if it is only in iCloud. */
  read(name: string): Promise<Uint8Array>;
  delete(name: string): Promise<void>;
}
```

- **Place:** a `Backups` folder in the container, outside `Documents`. The Files app doesn't show it, as with Google Drive's app data folder. The owner can delete it as a whole in the phone's iCloud settings, and Export backup covers wanting the file itself.
- **Listing:** one `NSMetadataQuery` at a time, started and stopped on the main thread, with a time limit. File names alone aren't enough: a new phone doesn't know the files until iCloud has told it about them.
- **Reading and writing** go through `NSFileCoordinator`, off the main thread. A new file is written elsewhere and then moved in, so a half-written one is never listed.
- **Configuration:** a config plugin adds the entitlements only when the build has a container ID. Without one, the app builds and signs as it does now, and iCloud isn't offered.

## Consequences

- We maintain the Swift ourselves, and Jest can't test it. It stays thin: retention, falling back to this phone and the wording are decided in TypeScript, against a fake module.
- `BackupTarget` stays as it is. Whether a Snapshot is uploaded is asked separately, for Settings → Backup.
- Nothing ties us to this choice. The files are ordinary files in Apple's container, so another module could read them later.
- If the module fails on a device, the fallback is `react-native-cloud-storage`, once #109 is settled or shown not to affect us.

## Still to verify (needs #42)

1. Write, list, read back and delete a file on a device signed in to iCloud.
2. A second phone, or a reinstall, lists and downloads the first one's Snapshots, and how long that takes.
3. Signing out while the app is open, and turning iCloud Drive off for the app only.
4. iCloud full: the `full` error arrives, and how soon.
5. The folder doesn't appear in the Files app.
