import { getCalendars, getLocales } from 'expo-localization';

import { deviceFormatContext } from '../device';
import { formatLocalDate } from '../format';

jest.mock('expo-localization', () => ({ getLocales: jest.fn(), getCalendars: jest.fn() }));

const mockLocales = getLocales as jest.Mock;
const mockCalendars = getCalendars as jest.Mock;

describe('deviceFormatContext', () => {
  it('reads the region, clock and time zone from the device', () => {
    mockLocales.mockReturnValue([{ languageTag: 'en-GB', regionCode: 'GB' }]);
    mockCalendars.mockReturnValue([{ uses24hourClock: true, timeZone: 'Europe/London' }]);
    expect(deviceFormatContext()).toEqual({
      locale: 'en-GB',
      uses24hourClock: true,
      timeZone: 'Europe/London',
    });
  });

  it('falls back to international English and the clock of the locale', () => {
    mockLocales.mockReturnValue([]);
    mockCalendars.mockReturnValue([{ uses24hourClock: null, timeZone: null }]);
    expect(deviceFormatContext()).toEqual({
      locale: 'en-001',
      uses24hourClock: null,
      timeZone: undefined,
    });
  });

  it.each([
    ['a US phone', { languageTag: 'en-US', regionCode: 'US' }, 'Dec 12', 'Dec 12, 2025'],
    [
      'US English, Region set to the UK',
      { languageTag: 'en-US', regionCode: 'GB' },
      '12 Dec',
      '12 Dec 2025',
    ],
    [
      'UK English, Region set to the US',
      { languageTag: 'en-GB', regionCode: 'US' },
      'Dec 12',
      'Dec 12, 2025',
    ],
    ['an Argentine phone', { languageTag: 'es-AR', regionCode: 'AR' }, '12 Dec', '12 Dec 2025'],
    [
      'Spanish with no region in the tag',
      { languageTag: 'es', regionCode: 'AR' },
      '12 Dec',
      '12 Dec 2025',
    ],
    [
      'no Region, taken from the tag',
      { languageTag: 'zh-Hans-GB', regionCode: null },
      '12 Dec',
      '12 Dec 2025',
    ],
  ])('puts day and month in the order of the region: %s', (_case, locale, thisYear, lastYear) => {
    mockLocales.mockReturnValue([locale]);
    mockCalendars.mockReturnValue([{ uses24hourClock: true, timeZone: 'UTC' }]);
    const ctx = { ...deviceFormatContext(), now: new Date('2026-12-23T12:00:00Z') };
    expect(formatLocalDate('2026-12-12', ctx)).toBe(thisYear);
    expect(formatLocalDate('2025-12-12', ctx)).toBe(lastYear);
  });
});
