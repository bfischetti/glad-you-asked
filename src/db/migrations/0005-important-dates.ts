import type { Migration } from '../migrate';

/** v5: a Friend's Important dates (#136): a day and month, and a year if it is known. */
export const importantDates: Migration = {
  version: 5,
  up: (db) =>
    db.execAsync(`
CREATE TABLE important_date (
  id         TEXT PRIMARY KEY NOT NULL,
  friend_id  TEXT NOT NULL REFERENCES friend (id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('birthday', 'other')),
  label      TEXT,
  month      INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  day        INTEGER NOT NULL,
  year       INTEGER,
  created_at TEXT NOT NULL
    CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]*Z'),
  -- A Birthday has no label of its own; any other has one.
  CHECK ((kind = 'birthday') = (label IS NULL)),
  CHECK (day BETWEEN 1 AND CASE WHEN month = 2 THEN 29 WHEN month IN (4, 6, 9, 11) THEN 30 ELSE 31 END)
) STRICT;
CREATE INDEX important_date_by_friend ON important_date (friend_id);
`),
};
