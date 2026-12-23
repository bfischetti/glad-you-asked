import { en, type Strings } from './en';
import { createTranslator, type TranslationKeyOf } from './translate';

export type { StringKey, TranslateParams, PluralCategory } from './translate';

/** Key of any English string, e.g. `'home.placeholder'`, or a plural base like `'date.weeksAgo'`. */
export type TranslationKey = TranslationKeyOf<Strings>;

/**
 * Translate a key into the current locale. English only for now; adding a locale
 * means adding a `Strings`-shaped file and choosing it here from the device locale.
 */
export const t = createTranslator(en);

/** Language of the UI strings. Dates use it too, with the device's region (see format.ts). */
export const UI_LANGUAGE = 'en';
