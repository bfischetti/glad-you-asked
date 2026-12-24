import {
  cloudFileName,
  readCloudFileName,
  shouldSnapshot,
  snapshotFileName,
  snapshotsToDelete,
  snapshotTimeFromName,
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

  const newest = <T extends { id: number }>(list: readonly T[]) =>
    list.reduce((a, b) => (a.id > b.id ? a : b));

  it('keeps 10', () => {
    expect(SNAPSHOTS_KEPT).toBe(10);
    for (const count of [1, 10]) {
      const list = snapshots(count);
      expect(snapshotsToDelete(list, newest(list))).toEqual([]);
    }
  });

  it('returns the oldest of 11', () => {
    const list = snapshots(11);
    expect(ids(snapshotsToDelete(list, newest(list)))).toEqual([0]);
  });

  it('goes by createdAt, not by the order given, and leaves its input alone', () => {
    const shuffled = [...snapshots(13)].sort((a, b) => ((a.id * 5) % 13) - ((b.id * 5) % 13));
    const order = ids(shuffled);
    expect(ids(snapshotsToDelete(shuffled, newest(shuffled))).sort()).toEqual([0, 1, 2]);
    expect(ids(shuffled)).toEqual(order);
  });

  it('never deletes the one just taken, though the others are dated later', () => {
    const list = snapshots(11);
    expect(ids(snapshotsToDelete(list, list[0]!))).toEqual([1]);
  });

  it('deletes those dated in the future first, so new ones are kept meanwhile', () => {
    // 0 to 2 were taken after the clock was corrected, 3 to 11 while it was ahead.
    const list = snapshots(12);
    expect(ids(snapshotsToDelete(list, list[2]!)).sort()).toEqual([3, 4]);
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

  it('gives a second one in the same second another name', () => {
    const time = at('2026-12-23T10:00:00.100Z');
    const first = snapshotFileName(time);
    const second = snapshotFileName(time, [first]);
    expect(second).toBe('glad-you-asked-20261223-100000-2.gyasnap');
    expect(snapshotFileName(time, [first, second])).toBe(
      'glad-you-asked-20261223-100000-3.gyasnap',
    );
  });
});

describe('snapshotTimeFromName', () => {
  it('reads the time back, to the second', () => {
    const time = at('2026-12-23T10:00:05.678Z');
    const name = snapshotFileName(time);
    for (const file of [name, snapshotFileName(time, [name])]) {
      expect(snapshotTimeFromName(file)).toEqual(at('2026-12-23T10:00:05.000Z'));
    }
  });

  it.each([
    '',
    'incoming.partial',
    'glad-you-asked-20261223-100000.gyasnap.partial',
    'my glad-you-asked-20261223-100000.gyasnap',
    'glad-you-asked-20261399-100000.gyasnap',
  ])('is null for "%s"', (name) => expect(snapshotTimeFromName(name)).toBeNull());
});

describe('names in the cloud', () => {
  it.each(['glad-you-asked-20261224-091500.gyasnap', 'glad-you-asked-20261224-091500-2.gyasnap'])(
    'say which phone made %s, when, and in which mode',
    (name) => {
      const cloudName = cloudFileName(name, '0a1b2c3d', 'plain');
      expect(readCloudFileName(cloudName)).toEqual({ phone: '0a1b2c3d', name, mode: 'plain' });
      expect(readCloudFileName(cloudFileName(name, '0a1b2c3d', 'encrypted'))).toMatchObject({
        name,
        mode: 'encrypted',
      });
      expect(snapshotTimeFromName(cloudName)).toEqual(new Date('2026-12-24T09:15:00Z'));
    },
  );

  it('belong to nobody known without an ID', () => {
    expect(readCloudFileName('glad-you-asked-20261224-091500.gyasnap')).toBeNull();
    expect(readCloudFileName('notes-p0a1b2c3dn.gyasnap')).toBeNull();
  });
});
