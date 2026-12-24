import { locksOnReturn } from '../appLock';

const left = new Date(2026, 11, 23, 14, 0, 0);
const after = (ms: number) => new Date(left.getTime() + ms);

it.each([
  [0, false],
  [60_000, false],
  [60_001, true],
  [24 * 60 * 60_000, true],
  // Setting the clock back isn't a way in.
  [-1, true],
])('after %i ms away: %s', (ms, locks) => {
  expect(locksOnReturn(left, after(ms))).toBe(locks);
});
