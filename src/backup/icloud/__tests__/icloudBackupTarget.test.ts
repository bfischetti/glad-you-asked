import { fakeICloud } from '../fakeICloud';
import { icloudBackupTarget } from '../icloudBackupTarget';

const NAME = 'glad-you-asked-20261224-091500-paaaaaaaae.gyasnap';
const BYTES = new Uint8Array([1, 2, 3]);
let fake: ReturnType<typeof fakeICloud>;
let target: ReturnType<typeof icloudBackupTarget>;

beforeEach(() => {
  jest.useFakeTimers();
  fake = fakeICloud();
  target = icloudBackupTarget(fake.icloud);
});
afterEach(() => void jest.useRealTimers());

/** What became of an upload so far. */
function upload(signal?: AbortSignal) {
  const outcome = { now: 'going on' as unknown };
  target.upload(NAME, BYTES, signal).then(
    () => (outcome.now = 'arrived'),
    (error) => (outcome.now = error.problem),
  );
  return outcome;
}
const wait = (ms: number) => jest.advanceTimersByTimeAsync(ms);

it('has arrived only once iOS says so', async () => {
  const outcome = upload();
  await wait(10_000);
  expect(fake.files.get(NAME)!.bytes).toEqual(BYTES);
  expect(outcome.now).toBe('going on');
  fake.send();
  await wait(2000);
  expect(outcome.now).toBe('arrived');
});

it.each(['full', 'offline', 'failed'] as const)('says that iCloud is %s', async (why) => {
  const outcome = upload();
  await wait(0);
  fake.refuse(why);
  await wait(2000);
  expect(outcome.now).toBe(why);
});

it('stops watching after a minute, and then only looks how it went, without writing again', async () => {
  const first = upload();
  await wait(62_000);
  expect(first.now).toBe('failed');
  expect(fake.files.has(NAME)).toBe(true);
  const second = upload();
  await wait(0);
  expect(second.now).toBe('failed');
  fake.send();
  const third = upload();
  await wait(0);
  expect(third.now).toBe('arrived');
  expect(fake.writes).toBe(1);
});

it('stops at once when it is no longer wanted', async () => {
  const abort = new AbortController();
  const outcome = upload(abort.signal);
  await wait(500);
  abort.abort();
  await wait(0);
  expect(outcome.now).toBe('failed');
  const never = upload(abort.signal);
  fake.files.clear();
  await wait(0);
  expect(never.now).toBe('failed');
  expect(fake.writes).toBe(1);
});

it('lists the Snapshots of all phones, and whether each has arrived', async () => {
  await fake.icloud.write(NAME, BYTES);
  await fake.icloud.write('other.gyasnap', BYTES);
  const createdAt = new Date('2026-12-24T09:15:00Z');
  expect(await target.listBackups()).toEqual([{ name: NAME, createdAt, arrived: false }]);
  fake.send();
  expect(await target.listBackups()).toEqual([{ name: NAME, createdAt, arrived: true }]);
  expect(await target.download(NAME)).toEqual(BYTES);
  await target.delete(NAME);
  expect(await target.listBackups()).toEqual([]);
});

it('tells iCloud Drive that is off from a failure', async () => {
  fake.broken = true;
  await expect(target.listBackups()).rejects.toMatchObject({ problem: 'failed' });
  await expect(target.download(NAME)).rejects.toMatchObject({ problem: 'failed' });
  fake.available = false;
  await expect(target.listBackups()).rejects.toMatchObject({ problem: 'accessLost' });
  await expect(target.upload(NAME, BYTES)).rejects.toMatchObject({ problem: 'accessLost' });
});

it.each(['write', 'delete', 'read', 'list'] as const)(
  'gives up on a %s without an answer',
  async (call) => {
    const stuck = jest.spyOn(fake.icloud, call).mockReturnValue(new Promise<never>(() => {}));
    const work = {
      write: () => target.upload(NAME, BYTES),
      delete: () => target.delete(NAME),
      read: () => target.download(NAME),
      list: () => target.listBackups(),
    }[call];
    const outcome = work().catch((error: unknown) => error);
    await wait(60_000);
    expect(await outcome).toMatchObject({ problem: 'failed' });
    expect(jest.getTimerCount()).toBe(0);
    // The next one works.
    stuck.mockRestore();
    expect(await target.listBackups()).toEqual([]);
  },
);
