import { en, type Strings } from './en';
import { createTranslator, type StringKey } from './translate';

export type { StringKey, TranslateParams } from './translate';

/** Key of any English string, e.g. `'home.placeholder'`. */
export type TranslationKey = StringKey<Strings>;

/**
 * Translate a key into the current locale. English only for now; adding a locale
 * means adding a `Strings`-shaped file and choosing it here from the device locale.
 */
export const t = createTranslator(en);
