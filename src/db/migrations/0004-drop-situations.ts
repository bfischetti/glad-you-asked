import type { Migration } from '../migrate';

/**
 * v4: `#situation` is an ordinary Tag (#134), so the Bullets that were tracked for it become plain
 * ones. Their text and Tags stay. `kind` still allows the old value, but nothing writes it.
 */
export const dropSituations: Migration = {
  version: 4,
  up: (db) =>
    db.execAsync(
      "UPDATE bullet SET kind = NULL, state = NULL, done_at = NULL WHERE kind = 'situation'",
    ),
};
