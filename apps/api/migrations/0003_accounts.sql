-- Accounts. See docs/accounts.md. Only adds to what is there, so the previous version keeps working.
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);

-- Addresses someone has proven are theirs. Several, because the one they sign in with
-- may not be the one they registered with, such as a private address from Apple.
CREATE TABLE emails (
  email TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX emails_by_user ON emails (user_id);

-- For signing in with Apple or Google, which is not built yet. The subject is their
-- permanent id for the person: unlike an email address, it never changes.
CREATE TABLE identities (
  provider TEXT NOT NULL CHECK (provider IN ('apple', 'google')),
  subject TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  PRIMARY KEY (provider, subject)
);
CREATE INDEX identities_by_user ON identities (user_id);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  last_used_at INTEGER NOT NULL
);
CREATE INDEX sessions_by_user ON sessions (user_id);

CREATE TABLE sign_in_codes (
  request_hash TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  email TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX sign_in_codes_by_email ON sign_in_codes (email, created_at);

-- One entry in the registration form, which is one vehicle. An email address can have several.
CREATE TABLE registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year INTEGER NOT NULL,
  entry_id TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  vehicle TEXT NOT NULL,
  party_size INTEGER NOT NULL,
  UNIQUE (year, entry_id)
);
CREATE INDEX registrations_by_email ON registrations (email);

-- Only links made by hand. Matching email addresses are found when needed.
CREATE TABLE links (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  registration_id INTEGER NOT NULL REFERENCES registrations (id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, registration_id)
);
CREATE INDEX links_by_registration ON links (registration_id);

CREATE TABLE access_requests (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, year)
);

-- By address rather than user, so someone can be added before they first sign in.
CREATE TABLE administrators (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  added_at INTEGER NOT NULL
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO settings (key, value) VALUES ('access', 'open');

-- Whose phone it is. Signing out leaves the phone registered for announcements.
ALTER TABLE devices ADD COLUMN session TEXT REFERENCES sessions (token_hash) ON DELETE SET NULL;
CREATE INDEX devices_by_session ON devices (session);
