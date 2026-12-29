-- What each account says it drives, shown to their group. See docs/accounts.md.
-- Only adds to what is there, so the previous version keeps working.
CREATE TABLE vehicles (
  user_id TEXT PRIMARY KEY REFERENCES "user" ("id") ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('land-rover', 'hybrid', 'other-make')),
  year INTEGER NOT NULL,
  model TEXT NOT NULL,
  color TEXT NOT NULL
);
