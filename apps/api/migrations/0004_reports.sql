-- Reports about obstacles and trail conditions. See docs/reports.md. Only adds to what is
-- there, so the previous version keeps working.

-- Spots people added. Places on the bundled map are not here: the server has no map.
CREATE TABLE obstacles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  -- Hash of the key of the device that named it.
  author TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE reports (
  -- Chosen by the app, so sending one twice does not post it twice.
  id TEXT PRIMARY KEY,
  -- 'place:' and a place's id on the bundled map, or the id of a row in obstacles.
  obstacle_id TEXT NOT NULL,
  condition TEXT NOT NULL,
  note TEXT NOT NULL,
  -- Hash of the device's key. Lets people delete their own, and limits how fast one can post.
  author TEXT NOT NULL,
  observed_at INTEGER NOT NULL,
  received_at INTEGER NOT NULL,
  -- Null without a photo.
  photo_bytes INTEGER,
  -- An organizer looked at it and kept it.
  reviewed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX reports_by_obstacle ON reports (obstacle_id, observed_at);
CREATE INDEX reports_by_author ON reports (author, received_at);

CREATE TABLE report_confirmations (
  report_id TEXT NOT NULL REFERENCES reports (id) ON DELETE CASCADE,
  author TEXT NOT NULL,
  confirmed_at INTEGER NOT NULL,
  PRIMARY KEY (report_id, author)
);

CREATE TABLE report_flags (
  report_id TEXT NOT NULL REFERENCES reports (id) ON DELETE CASCADE,
  author TEXT NOT NULL,
  PRIMARY KEY (report_id, author)
);

-- Goes up with every change, so phones that are up to date cost one row to answer.
INSERT INTO settings (key, value) VALUES ('reports_version', '1');
