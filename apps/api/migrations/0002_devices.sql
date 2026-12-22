-- Replaces the Expo push tokens. No version that used them was ever deployed.
DROP TABLE push_tokens;

CREATE TABLE devices (
  token TEXT PRIMARY KEY,
  platform TEXT NOT NULL CHECK (platform IN ('ios', 'android')),
  sandbox INTEGER NOT NULL DEFAULT 0,
  registered_at INTEGER NOT NULL
);
