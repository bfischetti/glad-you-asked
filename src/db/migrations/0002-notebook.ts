import type { Migration } from '../migrate';

/** `col` holds an ISO-8601 UTC timestamp as written by `Date#toISOString()`. */
const isoUtc = (col: string) =>
  `${col} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]*Z'`;

/** `col` holds a local calendar date, `YYYY-MM-DD`. */
const localDate = (col: string) => `${col} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`;

/**
 * v2: every M1 table (#4). IDs are random UUIDs stored as TEXT; timestamps are
 * ISO-8601 UTC strings; Spoke on is a local `YYYY-MM-DD` date. See src/db/README.md.
 */
export const notebook: Migration = {
  version: 2,
  up: (db) =>
    db.execAsync(`
CREATE TABLE friend (
  id          TEXT PRIMARY KEY NOT NULL,
  name        TEXT NOT NULL,
  created_at  TEXT NOT NULL CHECK (${isoUtc('created_at')}),
  archived_at TEXT CHECK (archived_at IS NULL OR ${isoUtc('archived_at')})
) STRICT;

CREATE TABLE relation (
  id         TEXT PRIMARY KEY NOT NULL,
  friend_id  TEXT NOT NULL REFERENCES friend (id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  relation   TEXT,
  note       TEXT,
  position   INTEGER NOT NULL,
  created_at TEXT NOT NULL CHECK (${isoUtc('created_at')})
) STRICT;
CREATE INDEX relation_by_friend ON relation (friend_id, position);

CREATE TABLE meetup (
  id         TEXT PRIMARY KEY NOT NULL,
  starts_at  TEXT NOT NULL CHECK (${isoUtc('starts_at')}),
  place      TEXT,
  created_at TEXT NOT NULL CHECK (${isoUtc('created_at')})
) STRICT;
CREATE INDEX meetup_by_start ON meetup (starts_at);

-- Attendance; position is the order Friends were added (after-prompt order).
CREATE TABLE meetup_friend (
  meetup_id TEXT NOT NULL REFERENCES meetup (id) ON DELETE CASCADE,
  friend_id TEXT NOT NULL REFERENCES friend (id) ON DELETE CASCADE,
  position  INTEGER NOT NULL,
  PRIMARY KEY (meetup_id, friend_id)
) STRICT;
CREATE INDEX meetup_friend_by_friend ON meetup_friend (friend_id);

-- A Note belongs to its Friend; its Meetup link is optional and never cascades (ADR-0001).
CREATE TABLE note (
  id         TEXT PRIMARY KEY NOT NULL,
  friend_id  TEXT NOT NULL REFERENCES friend (id) ON DELETE CASCADE,
  meetup_id  TEXT REFERENCES meetup (id) ON DELETE SET NULL,
  spoke_on   TEXT NOT NULL CHECK (${localDate('spoke_on')}),
  written_at TEXT NOT NULL CHECK (${isoUtc('written_at')}),
  updated_at TEXT NOT NULL CHECK (${isoUtc('updated_at')})
) STRICT;
CREATE UNIQUE INDEX note_one_per_friend_per_meetup
  ON note (friend_id, meetup_id) WHERE meetup_id IS NOT NULL;
CREATE INDEX note_by_friend ON note (friend_id, spoke_on);
CREATE INDEX note_by_meetup ON note (meetup_id);

-- Removing a Friend from a Meetup turns their Note for it into a Standalone note,
-- keeping its Spoke on date (ADR-0001). Also fires when attendance cascades away.
CREATE TRIGGER note_standalone_when_attendance_removed
AFTER DELETE ON meetup_friend
BEGIN
  UPDATE note SET meetup_id = NULL
  WHERE meetup_id = OLD.meetup_id AND friend_id = OLD.friend_id;
END;

-- kind/state exist only for Follow-ups and Situations; done_at only when Done.
CREATE TABLE bullet (
  id       TEXT PRIMARY KEY NOT NULL,
  note_id  TEXT NOT NULL REFERENCES note (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  text     TEXT NOT NULL,
  kind     TEXT CHECK (kind IN ('followup', 'situation')),
  state    TEXT CHECK (state IN ('open', 'done')),
  done_at  TEXT CHECK (done_at IS NULL OR ${isoUtc('done_at')}),
  CHECK ((kind IS NULL) = (state IS NULL)),
  -- IS, not =: with state NULL, '=' yields NULL and SQLite would accept the row.
  CHECK ((state IS 'done') = (done_at IS NOT NULL))
) STRICT;
CREATE INDEX bullet_by_note ON bullet (note_id, position);
CREATE INDEX bullet_open_by_kind ON bullet (kind, state) WHERE kind IS NOT NULL;

CREATE TABLE bullet_tag (
  bullet_id TEXT NOT NULL REFERENCES bullet (id) ON DELETE CASCADE,
  tag       TEXT NOT NULL,
  PRIMARY KEY (bullet_id, tag)
) STRICT, WITHOUT ROWID;
CREATE INDEX bullet_tag_by_tag ON bullet_tag (tag);

-- OS notification ids, so editing or deleting a Meetup can cancel them first.
CREATE TABLE scheduled_notification (
  meetup_id          TEXT NOT NULL REFERENCES meetup (id) ON DELETE CASCADE,
  kind               TEXT NOT NULL CHECK (kind IN ('before', 'after')),
  os_notification_id TEXT NOT NULL,
  PRIMARY KEY (meetup_id, kind)
) STRICT;

CREATE TABLE setting (
  key   TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
) STRICT;
`),
};
