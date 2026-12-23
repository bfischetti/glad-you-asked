import { getCalendars, getLocales } from 'expo-localization';

import { UI_LANGUAGE } from '.';
import { formattingLocale, type FormatContext } from './format';

/**
 * The device's formatting settings: its Region setting (which can differ from the region of
 * its language), 12/24 h setting and time zone. Read on each call, so changes in system settings
 * apply the next time a screen renders.
 */
export function deviceFormatContext(): FormatContext {
  const locale = getLocales()[0];
  const calendar = getCalendars()[0];
  return {
    locale: formattingLocale(UI_LANGUAGE, locale?.regionCode ?? regionOf(locale?.languageTag)),
    uses24hourClock: calendar?.uses24hourClock ?? null,
    timeZone: calendar?.timeZone ?? undefined,
  };
}

/** The region in a language tag, e.g. `GB` in `en-GB`. */
function regionOf(languageTag: string | undefined): string | null {
  return (
    languageTag?.split('-').find((part, i) => i > 0 && /^([A-Z]{2}|\d{3})$/.test(part)) ?? null
  );
}
