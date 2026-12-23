import type { Migration } from '../migrate';

/**
 * v3: when each scheduled notification fires (#26), so it can be scheduled again at the
 * same moment after the Settings change. Nothing had written to the table before.
 */
export const reminderTimes: Migration = {
  version: 3,
  up: (db) =>
    db.execAsync(`
DROP TABLE scheduled_notification;
CREATE TABLE scheduled_notification (
  meetup_id          TEXT NOT NULL REFERENCES meetup (id) ON DELETE CASCADE,
  kind               TEXT NOT NULL CHECK (kind IN ('before', 'after')),
  os_notification_id TEXT NOT NULL,
  fires_at           TEXT NOT NULL
    CHECK (fires_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9]*Z'),
  PRIMARY KEY (meetup_id, kind)
) STRICT;
`),
};
