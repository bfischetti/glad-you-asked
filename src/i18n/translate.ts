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

export type TranslateParams = Readonly<Record<string, string | number>>;

export type Translate<T extends StringTree> = (
  key: StringKey<T>,
  params?: TranslateParams,
) => string;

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
 * `{{name}}`; ones without a matching parameter are left as-is.
 */
export function createTranslator<T extends StringTree>(strings: T): Translate<T> {
  return (key, params) => {
    const template = lookup(strings, key);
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
