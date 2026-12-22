CREATE TABLE announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE push_tokens (
  token TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
