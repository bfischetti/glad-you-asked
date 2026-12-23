/**
 * How long ago a date was, in the steps the owner sees ("in touch 3 weeks ago").
 * Produced by the Last in touch rule (#8) from a date and today; formatted into
 * copy by `formatRelativeDay` in src/i18n/format.ts.
 *
 * Steps (#8): 0 days → today; 1 → yesterday; 2–6 → days; 7–29 → weeks;
 * 30–364 → months; ≥ 365 → years. `count` is the whole number of that unit.
 */
export type DayBucket =
  | { unit: 'today' }
  | { unit: 'yesterday' }
  | { unit: 'days' | 'weeks' | 'months' | 'years'; count: number };
