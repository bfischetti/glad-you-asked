import { getCalendars } from 'expo-localization';

/**
 * A wall-clock hour in the device's locale and 12/24 h setting: "09:00", "9:00 AM". The setting
 * has to be read separately, because `Intl` only knows the locale's own preference.
 */
export function formatHour(hour: number): string {
  const uses24hourClock = getCalendars()[0]?.uses24hourClock ?? null;
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    ...(uses24hourClock === null ? {} : { hourCycle: uses24hourClock ? 'h23' : 'h12' }),
  }).format(new Date(2026, 0, 1, hour));
}
