import { draftKeeper, KEEP_EVERY_MS } from '../draftKeeper';

const content = (text: string) => ({ spokeOn: '2026-12-29', bullets: [{ id: null, text }] });

function setUp(existingId?: string) {
  const keep = jest.fn(async (..._: unknown[]) => {});
  const remove = jest.fn(async (_: string) => {});
  let n = 0;
  const keeper = draftKeeper({ newId: () => `d-${++n}`, keep, remove }, existingId);
  return { keeper, keep, remove };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('writes once a second while the owner types without a pause', () => {
  const { keeper, keep } = setUp();
  for (let i = 1; i <= 30; i++) {
    keeper.changed(content(`${i}`));
    jest.advanceTimersByTime(100);
  }
  expect(keep.mock.calls).toEqual([
    ['d-1', content('10')],
    ['d-1', content('20')],
    ['d-1', content('30')],
  ]);
  jest.advanceTimersByTime(KEEP_EVERY_MS * 5);
  expect(keep).toHaveBeenCalledTimes(3);
});

it('writes at once when the app goes away, and only if something is waiting', () => {
  const { keeper, keep } = setUp();
  keeper.flush();
  expect(keep).not.toHaveBeenCalled();
  keeper.changed(content('Rome'));
  keeper.flush();
  expect(keep).toHaveBeenCalledWith('d-1', content('Rome'));
  jest.advanceTimersByTime(KEEP_EVERY_MS);
  expect(keep).toHaveBeenCalledTimes(1);
});

it('removes the Draft once there is nothing to keep, and keeps what is typed after that', () => {
  const { keeper, keep, remove } = setUp('old');
  expect(keeper.keptId()).toBe('old');
  keeper.changed(null);
  keeper.flush();
  expect(remove).toHaveBeenCalledWith('old');
  keeper.changed(content('Rome'));
  keeper.flush();
  expect(keep).toHaveBeenCalledWith('old', content('Rome'));
});

it('does not bring cleared text back when a write fails after that', async () => {
  const { keeper, keep, remove } = setUp('old');
  let fail = () => {};
  keep.mockReturnValueOnce(new Promise((_, reject) => (fail = () => reject(new Error('disk')))));
  keeper.changed(content('Rome'));
  keeper.flush();
  keeper.changed(null);
  fail();
  await jest.advanceTimersByTimeAsync(KEEP_EVERY_MS);
  expect(remove.mock.calls).toEqual([['old']]);
  expect(keep).toHaveBeenCalledTimes(1);
});

it('tries again to remove the Draft, and still knows it when more is typed', async () => {
  const { keeper, keep, remove } = setUp('old');
  remove.mockRejectedValueOnce(new Error('disk')).mockRejectedValueOnce(new Error('disk'));
  keeper.changed(null);
  keeper.flush();
  await jest.advanceTimersByTimeAsync(0);
  keeper.flush();
  expect(remove).toHaveBeenCalledTimes(2);
  // The notebook has one Draft per edit: another id would be refused.
  keeper.changed(content('Rome'));
  await jest.advanceTimersByTimeAsync(KEEP_EVERY_MS);
  expect(keep.mock.calls).toEqual([['old', content('Rome')]]);
  keeper.flush();
  expect(remove).toHaveBeenCalledTimes(2);
});

it('writes nothing for a Note that never had text', async () => {
  const { keeper, keep, remove } = setUp();
  keeper.changed(content('R'));
  keeper.changed(null);
  keeper.flush();
  await keeper.discard();
  expect(keep).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});

it('writes nothing while the Note is being saved, and what was waiting if that fails', () => {
  const { keeper, keep } = setUp();
  keeper.changed(content('Rome'));
  keeper.pause();
  jest.advanceTimersByTime(KEEP_EVERY_MS);
  keeper.flush();
  expect(keep).not.toHaveBeenCalled();
  keeper.resume();
  expect(keep).toHaveBeenCalledWith('d-1', content('Rome'));
});

it('discards for good, also what was not written yet', async () => {
  const { keeper, keep, remove } = setUp('old');
  keeper.changed(content('Rome'));
  await keeper.discard();
  expect(remove).toHaveBeenCalledWith('old');
  keeper.flush();
  jest.advanceTimersByTime(KEEP_EVERY_MS);
  expect(keep).not.toHaveBeenCalled();
});

it('finishes with the latest text, and not before it is written', async () => {
  const { keeper, keep } = setUp();
  let written = () => {};
  keep.mockReturnValueOnce(new Promise((resolve) => (written = resolve)));
  keeper.changed(content('Rome'));
  keeper.flush();
  const finished = jest.fn();
  void keeper.finish().then(finished);
  await jest.advanceTimersByTimeAsync(0);
  expect(finished).not.toHaveBeenCalled();
  written();
  await jest.advanceTimersByTimeAsync(0);
  expect(finished).toHaveBeenCalled();
  expect(keep).toHaveBeenCalledTimes(1);
});

it('says when it could not finish, also if the write had already failed', async () => {
  const { keeper, keep } = setUp();
  keep.mockRejectedValueOnce(new Error('disk')).mockRejectedValueOnce(new Error('disk'));
  keeper.changed(content('Rome'));
  keeper.flush();
  await expect(keeper.finish()).rejects.toThrow('disk');
  await keeper.finish();
  expect(keep).toHaveBeenCalledTimes(3);
  expect(keep).toHaveBeenLastCalledWith('d-1', content('Rome'));
});

it('tries again after a failed write, with the latest text', async () => {
  const { keeper, keep } = setUp();
  keep.mockRejectedValueOnce(new Error('disk'));
  keeper.changed(content('Rome'));
  keeper.flush();
  await jest.advanceTimersByTimeAsync(0);
  keeper.flush();
  expect(keep).toHaveBeenCalledTimes(2);

  keep.mockRejectedValueOnce(new Error('disk'));
  keeper.changed(content('Rome!'));
  keeper.flush();
  keeper.changed(content('Rome!!'));
  await jest.advanceTimersByTimeAsync(KEEP_EVERY_MS);
  expect(keep).toHaveBeenLastCalledWith('d-1', content('Rome!!'));
});
