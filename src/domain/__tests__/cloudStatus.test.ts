import { asksBeforePlainCloud, cloudKept, cloudLast, cloudWarning } from '../cloudStatus';

const at = new Date('2026-12-24T09:00:00Z');
const idle = {
  copying: false,
  looking: false,
  trouble: null,
  arrivedAt: null,
  waitingSince: null,
} as const;

describe('cloudLast', () => {
  it.each([
    [idle, 'none'],
    [{ ...idle, trouble: 'offline' }, 'offline'],
    [{ ...idle, trouble: 'full' }, 'none'],
    [{ ...idle, arrivedAt: at }, at],
    [{ ...idle, arrivedAt: at, trouble: 'offline' }, at],
    [{ ...idle, arrivedAt: at, copying: true }, 'copying'],
    [{ ...idle, looking: true, trouble: 'offline' }, 'copying'],
    // Known already, so looking again changes nothing on the screen.
    [{ ...idle, arrivedAt: at, looking: true }, at],
  ] as const)('of %j is %s', (progress, expected) => {
    expect(cloudLast(progress)).toEqual(expected);
  });
});

describe('cloudKept', () => {
  const old = new Date(at.getTime() - 3 * 24 * 60 * 60 * 1000);
  it.each([
    [idle, 'nothing'],
    [{ ...idle, trouble: 'offline' }, 'nothing'],
    [{ ...idle, trouble: 'full' }, 'nothing'],
    [{ ...idle, waitingSince: old }, 'nothing'],
    [{ ...idle, copying: true }, 'phoneOnly'],
    [{ ...idle, looking: true }, 'phoneOnly'],
    [{ ...idle, trouble: 'accessLost' }, 'phoneOnly'],
    // It can't be checked, and Google may have deleted them along with the access.
    [{ ...idle, trouble: 'accessLost', arrivedAt: at }, 'phoneOnly'],
    [{ ...idle, arrivedAt: at }, 'copied'],
    [{ ...idle, arrivedAt: at, copying: true, looking: true }, 'copied'],
    [{ ...idle, arrivedAt: at, trouble: 'offline', waitingSince: at }, 'copied'],
    [{ ...idle, arrivedAt: at, trouble: 'full' }, 'stuck'],
    [{ ...idle, arrivedAt: at, trouble: 'offline', waitingSince: old }, 'stuck'],
  ] as const)('of %j is %s', (progress, expected) => {
    expect(cloudKept(progress, at)).toBe(expected);
  });
});

describe('cloudWarning', () => {
  const after = (ms: number) => new Date(at.getTime() + ms);
  const days3 = 3 * 24 * 60 * 60 * 1000;

  it('names what only the owner can solve', () => {
    expect(cloudWarning({ ...idle, trouble: 'accessLost' }, at)).toBe('accessLost');
    expect(cloudWarning({ ...idle, trouble: 'full', waitingSince: at }, after(days3))).toBe('full');
  });

  it('says that backups are behind only after 3 days, whatever the reason', () => {
    for (const trouble of ['offline', 'failed', null] as const) {
      const progress = { ...idle, trouble, waitingSince: at };
      expect(cloudWarning(progress, after(days3 - 1))).toBeNull();
      expect(cloudWarning(progress, after(days3))).toBe('behind');
    }
    expect(cloudWarning(idle, after(days3))).toBeNull();
  });
});

describe('asksBeforePlainCloud', () => {
  const off = { mode: null, toCloud: false };

  it('asks when Not encrypted Snapshots would start going to the cloud', () => {
    for (const before of [
      off,
      { mode: 'plain', toCloud: false },
      { mode: 'encrypted', toCloud: true },
      { mode: null, toCloud: true },
    ] as const) {
      expect(asksBeforePlainCloud({ restoredMode: 'plain', toCloud: true, before })).toBe(true);
    }
  });

  it('does not when that was agreed, when they are encrypted, or stay on the phone', () => {
    const agreed = { mode: 'plain', toCloud: true } as const;
    expect(asksBeforePlainCloud({ restoredMode: 'plain', toCloud: true, before: agreed })).toBe(
      false,
    );
    expect(asksBeforePlainCloud({ restoredMode: 'encrypted', toCloud: true, before: off })).toBe(
      false,
    );
    expect(asksBeforePlainCloud({ restoredMode: 'plain', toCloud: false, before: off })).toBe(
      false,
    );
  });
});
