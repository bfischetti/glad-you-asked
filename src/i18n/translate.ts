/** A tree of user-facing strings, e.g. `{ home: { title: 'Home' } }`. */
export interface StringTree {
  readonly [key: string]: string | StringTree;
}

/** Every dotted path to a string leaf: `'home.title' | 'home.empty' | …`. */
export type StringKey<T extends StringTree> = {
  [K in keyof T & string]: T[K] extends string
    ? K
    : T[K] extends StringTree
      ? `${K}.${StringKey<T[K]>}`
      : never;
}[keyof T & string];

/** Plural form suffixes (i18next convention). English uses `one` and `other`. */
export type PluralCategory = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';

/** `'date.weeks'` for leaves `'date.weeks_one'` / `'date.weeks_other'`: chosen by `count`. */
export type PluralKey<K extends string> = K extends `${infer Base}_${PluralCategory}`
  ? Base
  : never;

export type TranslationKeyOf<T extends StringTree> = StringKey<T> | PluralKey<StringKey<T>>;

export type TranslateParams = Readonly<Record<string, string | number>>;

export type Translate<T extends StringTree> = (
  key: TranslationKeyOf<T>,
  params?: TranslateParams,
) => string;

export type PluralRule = (count: number) => PluralCategory;

export const englishPlural: PluralRule = (count) => (count === 1 ? 'one' : 'other');

function lookup(tree: StringTree, key: string): string | undefined {
  let node: string | StringTree | undefined = tree;
  for (const part of key.split('.')) {
    if (node === undefined || typeof node === 'string') return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

/**
 * Builds a typed `t()` for one locale's strings. Placeholders are written
 * `{{name}}`; ones without a matching parameter are left as-is. A key with
 * `_one` / `_other` forms is used without the suffix and picks its form from
 * `params.count`.
 */
export function createTranslator<T extends StringTree>(
  strings: T,
  plural: PluralRule = englishPlural,
): Translate<T> {
  return (key, params) => {
    const count = params?.count;
    const template =
      lookup(strings, key) ??
      (typeof count === 'number'
        ? (lookup(strings, `${key}_${plural(count)}`) ?? lookup(strings, `${key}_other`))
        : undefined);
    if (template === undefined) {
      throw new Error(`Missing translation for "${key}"`);
    }
    if (!params) return template;
    return template.replace(/\{\{(\w+)\}\}/g, (placeholder, name: string) => {
      const value = params[name];
      return value === undefined ? placeholder : String(value);
    });
  };
}
