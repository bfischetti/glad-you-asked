import type { ICloudBackups } from './icloudBackupTarget';

type File = Awaited<ReturnType<ICloudBackups['list']>>[number];

/** Test only: iCloud as the phone shows it. A file written here waits until `send` or `refuse`. */
export function fakeICloud() {
  const files = new Map<string, { bytes: Uint8Array; state: Omit<File, 'name'> }>();
  const fake = {
    files,
    available: true,
    /** Every call but `isAvailable` fails while true. */
    broken: false,
    writes: 0,
    send: () => files.forEach((file) => (file.state = { isUploaded: true })),
    refuse: (uploadError: NonNullable<File['uploadError']>) =>
      files.forEach((file) => (file.state = { isUploaded: false, uploadError })),
  };
  const works = async () => {
    if (fake.broken) throw new Error('native');
  };
  const icloud: ICloudBackups = {
    isAvailable: () => fake.available,
    async write(name, bytes) {
      await works();
      fake.writes++;
      files.set(name, { bytes, state: { isUploaded: false } });
    },
    async list() {
      await works();
      return [...files].map(([name, { state }]) => ({ name, ...state }));
    },
    async read(name) {
      await works();
      return files.get(name)!.bytes;
    },
    async delete(name) {
      await works();
      files.delete(name);
    },
  };
  return Object.assign(fake, { icloud });
}
