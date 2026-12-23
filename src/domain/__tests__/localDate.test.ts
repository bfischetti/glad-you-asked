import { daysBetween, toLocalDate } from '../localDate';

describe('toLocalDate', () => {
  it('uses the wall-clock date on the phone, at both ends of the day', () => {
    expect(toLocalDate(new Date(2026, 11, 12, 0, 0))).toBe('2026-12-12');
    expect(toLocalDate(new Date(2026, 11, 12, 23, 59))).toBe('2026-12-12');
  });

  it('pads months and days', () => {
    expect(toLocalDate(new Date(2026, 0, 3, 12, 0))).toBe('2026-01-03');
  });
});

describe('daysBetween', () => {
  it('counts whole calendar days', () => {
    expect(daysBetween('2026-12-12', '2026-12-12')).toBe(0);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2026-01-01', '2027-01-01')).toBe(365);
  });

  it('is negative when the second date is earlier', () => {
    expect(daysBetween('2026-12-13', '2026-12-12')).toBe(-1);
  });

  it('rejects anything that is not a real YYYY-MM-DD date', () => {
    expect(() => daysBetween('2026-12-12T10:00:00Z', '2026-12-13')).toThrow(/2026-12-12T10/);
    expect(() => daysBetween('2026-02-30', '2026-12-13')).toThrow(/2026-02-30/);
  });
});
