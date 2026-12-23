import {
  shouldSnapshot,
  snapshotFileName,
  snapshotsToDelete,
  SNAPSHOTS_KEPT,
} from '../snapshotSchedule';

const at = (iso: string) => new Date(iso);

describe('shouldSnapshot', () => {
  const lastSnapshotAt = at('2026-12-23T10:00:00.000Z');

  it('is true with no previous Snapshot', () => {
    expect(shouldSnapshot({ lastSnapshotAt: null, now: lastSnapshotAt })).toBe(true);
  });

  it.each([
    ['2026-12-23T10:00:00.000Z', false],
    ['2026-12-23T10:59:00.000Z', false],
    ['2026-12-23T10:59:59.999Z', false],
    ['2026-12-23T11:00:00.000Z', true],
    ['2026-12-24T10:00:00.000Z', true],
  ])('with a Snapshot at 10:00, at %s it is %s', (now, expected) => {
    expect(shouldSnapshot({ lastSnapshotAt, now: at(now) })).toBe(expected);
  });

  it('is true when the last Snapshot is in the future, so a corrected clock never stops backups', () => {
    expect(shouldSnapshot({ lastSnapshotAt, now: at('2026-12-23T09:59:59.000Z') })).toBe(true);
  });
});

describe('snapshotsToDelete', () => {
  const snapshots = (count: number) =>
    Array.from({ length: count }, (_, i) => ({ id: i, createdAt: new Date(i * 1000) }));
  const ids = (list: readonly { id: number }[]) => list.map((s) => s.id);

  it('keeps 10', () => {
    expect(SNAPSHOTS_KEPT).toBe(10);
    expect(snapshotsToDelete([])).toEqual([]);
    expect(snapshotsToDelete(snapshots(10))).toEqual([]);
  });

  it('returns the oldest of 11', () => {
    expect(ids(snapshotsToDelete(snapshots(11)))).toEqual([0]);
  });

  it('goes by createdAt, not by the order given, and leaves its input alone', () => {
    const shuffled = [...snapshots(13)].sort((a, b) => ((a.id * 5) % 13) - ((b.id * 5) % 13));
    const order = ids(shuffled);
    expect(ids(snapshotsToDelete(shuffled)).sort()).toEqual([0, 1, 2]);
    expect(ids(shuffled)).toEqual(order);
  });
});

describe('snapshotFileName', () => {
  it('is the createdAt in UTC, whatever the timezone of the phone', () => {
    expect(snapshotFileName(at('2026-12-23T23:04:05.678-05:00'))).toBe(
      'glad-you-asked-20261224-040405.gyasnap',
    );
  });

  it('pads every part and sorts chronologically', () => {
    const dates = ['2026-01-02T03:04:05Z', '2026-01-02T13:00:00Z', '2026-10-01T00:00:00Z'];
    const names = dates.map((iso) => snapshotFileName(at(iso)));
    expect(names[0]).toBe('glad-you-asked-20260102-030405.gyasnap');
    expect([...names].reverse().sort()).toEqual(names);
  });
});
