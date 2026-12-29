-- What each account wants to be told. No row means everything, which is the default.
-- Only adds to what is there, so the previous version keeps working.
CREATE TABLE notification_settings (
  user_id TEXT PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  news INTEGER NOT NULL DEFAULT 1,
  join_requests INTEGER NOT NULL DEFAULT 1,
  sign_ups INTEGER NOT NULL DEFAULT 1
);
