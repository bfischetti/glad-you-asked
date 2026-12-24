/** @jest-environment node */
import { driveBackupTarget } from '../driveBackupTarget';
import { CloudError } from '../../cloudError';
import { FakeDrive, problem } from '../fakeDrive';

const OLD = 'glad-you-asked-20261220-080000.gyasnap';
const NEW = 'glad-you-asked-20261224-091500.gyasnap';

let drive: FakeDrive;
let tokens: string[];
const forgetToken = jest.fn(async () => void tokens.shift());
const accessToken = jest.fn(async () => tokens[0]!);
const target = () => driveBackupTarget({ accessToken, forgetToken }, drive.fetch);

beforeEach(() => {
  jest.clearAllMocks();
  drive = new FakeDrive();
  tokens = ['token-1', 'token-2'];
});
afterEach(() => jest.useRealTimers());

it('stores a file in the app’s own folder and gives the same bytes back', async () => {
  // Every byte, and what looks like the end of a part.
  const file = new Uint8Array([
    ...Array.from({ length: 256 }, (_, i) => i),
    ...Buffer.from('\r\n--gyasnap\r\n\r\n'),
  ]);
  await target().upload(NEW, file);
  expect(drive.files.map(({ name }) => name)).toEqual([NEW]);
  expect(await target().download(NEW)).toEqual(file);
});

it('lists Snapshots from every page, and nothing else', async () => {
  drive.pageSize = 1;
  [OLD, 'settings.json', NEW].forEach((name) => drive.add(name));
  expect(await target().listBackups()).toEqual([
    { name: OLD, createdAt: new Date('2026-12-20T08:00:00Z') },
    { name: NEW, createdAt: new Date('2026-12-24T09:15:00Z') },
  ]);
});

it('deletes only the file with that name, and any copy of it', async () => {
  // An upload whose answer was lost can leave a second file with the same name.
  [OLD, NEW, OLD].forEach((name) => drive.add(name));
  expect(await target().listBackups()).toHaveLength(2);
  await target().delete(OLD);
  expect(drive.files.map(({ name }) => name)).toEqual([NEW]);
});

it('gets a new token when Google refuses the old one', async () => {
  drive.valid = new Set(['token-2']);
  drive.add(NEW);
  expect(await target().listBackups()).toHaveLength(1);
  expect(forgetToken).toHaveBeenCalledWith('token-1');
});

it('says that access is lost when a new token is refused too, and stops trying', async () => {
  drive.valid = new Set();
  await expect(target().listBackups()).rejects.toMatchObject({ problem: 'accessLost' });
  expect(drive.requests).toHaveLength(2);
});

it.each([
  [403, 'storageQuotaExceeded', 'full'],
  [403, 'insufficientPermissions', 'accessLost'],
  [403, 'userRateLimitExceeded', 'failed'],
  [500, 'backendError', 'failed'],
])('tells what %i %s means: %s', async (status, reason, expected) => {
  drive.next = async () => problem(status, reason);
  await expect(target().upload(NEW, new Uint8Array([1]))).rejects.toMatchObject({
    problem: expected,
  });
  expect(drive.files).toEqual([]);
});

it('tells no connection from an answer that makes no sense', async () => {
  drive.next = () => Promise.reject(new TypeError('Network request failed'));
  await expect(target().listBackups()).rejects.toMatchObject({ problem: 'offline' });
  drive.next = async () => new Response('<html>', { status: 502 });
  await expect(target().listBackups()).rejects.toMatchObject({ problem: 'failed' });
  await expect(target().download(NEW)).rejects.toMatchObject({ problem: 'failed' });
});

it('passes on that nobody is signed in, and sends nothing', async () => {
  accessToken.mockRejectedValueOnce(new CloudError('accessLost', 'not signed in'));
  await expect(target().listBackups()).rejects.toMatchObject({ problem: 'accessLost' });
  accessToken.mockRejectedValueOnce(new Error('NETWORK_ERROR'));
  await expect(target().listBackups()).rejects.toMatchObject({ problem: 'failed' });
  expect(drive.requests).toEqual([]);
});

it('gives up on a request that never ends, so that later backups can run', async () => {
  jest.useFakeTimers();
  drive.next = ({ signal }) =>
    new Promise((_, reject) => signal!.addEventListener('abort', () => reject(signal!.reason)));
  const listing = expect(target().listBackups()).rejects.toMatchObject({ problem: 'offline' });
  await jest.advanceTimersByTimeAsync(60_000);
  await listing;
});

it('never puts the token or Google’s answer in an error', async () => {
  drive.next = async () => problem(500, 'secret-answer');
  const error: Error = await target()
    .listBackups()
    .then(
      () => new Error('It should have failed'),
      (reason) => reason,
    );
  expect(error).toBeInstanceOf(CloudError);
  expect(`${error.message} ${JSON.stringify(error)}`).not.toMatch(/token-1|secret-answer/);
});

it('stops an upload that is no longer wanted', async () => {
  const abort = new AbortController();
  drive.next = ({ signal }) =>
    new Promise((_, reject) => {
      signal!.addEventListener('abort', () => reject(signal!.reason));
      abort.abort();
    });
  await expect(target().upload(NEW, new Uint8Array([1]), abort.signal)).rejects.toMatchObject({
    problem: 'offline',
  });
});

it.each(['the token', 'forgetting a refused one'])('gives up when %s never comes', async (what) => {
  jest.useFakeTimers();
  if (what === 'the token') accessToken.mockReturnValueOnce(new Promise(() => {}));
  else {
    drive.next = async () => new Response('', { status: 401 });
    forgetToken.mockReturnValueOnce(new Promise(() => {}));
  }
  const listing = target()
    .listBackups()
    .catch((error: unknown) => error);
  await jest.advanceTimersByTimeAsync(60_000);
  expect(await listing).toMatchObject({ problem: 'failed' });
  // The next one works.
  drive.next = null;
  expect(await target().listBackups()).toEqual([]);
});

it('says that access is lost when it was taken away while the old token still worked', async () => {
  drive.next = async () => new Response('', { status: 401 });
  accessToken
    .mockResolvedValueOnce('token-1')
    .mockRejectedValueOnce(new CloudError('accessLost', 'no token'));
  await expect(target().listBackups()).rejects.toMatchObject({ problem: 'accessLost' });
});
