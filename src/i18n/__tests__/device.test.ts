import { getCalendars, getLocales } from 'expo-localization';

import { deviceFormatContext } from '../device';

jest.mock('expo-localization', () => ({ getLocales: jest.fn(), getCalendars: jest.fn() }));

const mockLocales = getLocales as jest.Mock;
const mockCalendars = getCalendars as jest.Mock;

describe('deviceFormatContext', () => {
  it('reads the region, clock and time zone from the device', () => {
    mockLocales.mockReturnValue([{ languageTag: 'es-AR' }]);
    mockCalendars.mockReturnValue([{ uses24hourClock: true, timeZone: 'America/Buenos_Aires' }]);
    expect(deviceFormatContext()).toEqual({
      locale: 'en-AR',
      uses24hourClock: true,
      timeZone: 'America/Buenos_Aires',
    });
  });

  it('falls back to the UI language and the locale default clock', () => {
    mockLocales.mockReturnValue([]);
    mockCalendars.mockReturnValue([{ uses24hourClock: null, timeZone: null }]);
    expect(deviceFormatContext()).toEqual({
      locale: 'en',
      uses24hourClock: null,
      timeZone: undefined,
    });
  });
});
