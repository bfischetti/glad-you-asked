import { getCalendars, getLocales } from 'expo-localization';

import { UI_LANGUAGE } from '.';
import { formattingLocale, type FormatContext } from './format';

/**
 * The device's formatting settings: region from its first preferred locale, its
 * 12/24 h setting and time zone. Read on each call, so changes in system settings
 * apply the next time a screen renders.
 */
export function deviceFormatContext(): FormatContext {
  const locale = getLocales()[0];
  const calendar = getCalendars()[0];
  return {
    locale: formattingLocale(UI_LANGUAGE, locale?.languageTag ?? UI_LANGUAGE),
    uses24hourClock: calendar?.uses24hourClock ?? null,
    timeZone: calendar?.timeZone ?? undefined,
  };
}
