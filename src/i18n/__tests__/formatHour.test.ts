import { getCalendars } from 'expo-localization';

import { formatHour } from '../formatHour';

jest.mock('expo-localization', () => ({ getCalendars: jest.fn() }));

const setClock = (uses24hourClock: boolean | null) =>
  jest.mocked(getCalendars).mockReturnValue([{ uses24hourClock }] as never);

describe('formatHour', () => {
  it('follows a 24 h setting even when the locale prefers 12 h', () => {
    setClock(true);
    expect(formatHour(9)).toMatch(/^0?9:00$/);
    expect(formatHour(23)).toBe('23:00');
  });

  it('follows a 12 h setting', () => {
    setClock(false);
    expect(formatHour(9)).toMatch(/^9:00\sAM$/);
    expect(formatHour(23)).toMatch(/^11:00\sPM$/);
  });

  it('leaves it to the locale when the setting is unknown', () => {
    setClock(null);
    expect(formatHour(9)).toMatch(/9:00/);
  });
});
