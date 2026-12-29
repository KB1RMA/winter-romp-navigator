-- What each account wants to be told. No row means everything, which is the default.
-- Only adds to what is there, so the previous version keeps working.
CREATE TABLE notification_settings (
  user_id TEXT PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  news INTEGER NOT NULL DEFAULT 1,
  join_requests INTEGER NOT NULL DEFAULT 1,
  sign_ups INTEGER NOT NULL DEFAULT 1
);

-- The owner's news choice, kept with the phone so that it outlasts their session.
ALTER TABLE devices ADD COLUMN news INTEGER NOT NULL DEFAULT 1;

-- One row for each sign-up email, to limit how many go out in a day. Says nothing about anyone.
CREATE TABLE sign_up_emails (sent_at INTEGER NOT NULL);
