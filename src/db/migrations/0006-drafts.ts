import type { Migration } from '../migrate';

/**
 * v6: Drafts (#111), the unsaved text of a Note. They belong to this phone, so they aren't in a
 * Snapshot. `bullets` is JSON: only ever read and written whole.
 */
export const drafts: Migration = {
  version: 6,
  up: (db) =>
    db.execAsync(`
CREATE TABLE draft (
  id         TEXT PRIMARY KEY NOT NULL,
  friend_id  TEXT NOT NULL REFERENCES friend (id) ON DELETE CASCADE,
  note_id    TEXT REFERENCES note (id) ON DELETE CASCADE,
  meetup_id  TEXT REFERENCES meetup (id) ON DELETE SET NULL,
  spoke_on   TEXT NOT NULL
    CHECK (spoke_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  bullets    TEXT NOT NULL,
  changed_at TEXT NOT NULL
    CHECK (changed_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]*Z'),
  -- A saved Note knows its own Meetup.
  CHECK (note_id IS NULL OR meetup_id IS NULL)
) STRICT;
CREATE INDEX draft_by_friend ON draft (friend_id);
CREATE UNIQUE INDEX draft_one_per_note ON draft (note_id) WHERE note_id IS NOT NULL;
CREATE UNIQUE INDEX draft_one_per_friend_per_meetup ON draft (meetup_id, friend_id)
  WHERE meetup_id IS NOT NULL;
-- As for Notes: the Draft stays, for a Standalone note with the Meetup's date.
CREATE TRIGGER draft_standalone_when_attendance_removed
AFTER DELETE ON meetup_friend
BEGIN
  UPDATE draft SET meetup_id = NULL
  WHERE meetup_id = OLD.meetup_id AND friend_id = OLD.friend_id;
END;
`),
};
