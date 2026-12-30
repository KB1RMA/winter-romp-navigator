-- Sign-in with Apple, Google, Facebook and email, run by Better Auth. See docs/accounts.md.
-- The previous version keeps working: its tables stay, but empty, so anyone signed in there
-- has to sign in again. A later migration can drop them.

-- These four are the library's, exactly as it defines them. test/auth-schema.test.ts checks that.
CREATE TABLE "user" (
  "id" TEXT NOT NULL PRIMARY KEY,
  -- First and last, from Apple or Google. Empty if neither gave one.
  "name" TEXT NOT NULL,
  -- Ends in .invalid when a provider gave no address it can prove. Never show one of those.
  "email" TEXT NOT NULL UNIQUE,
  "emailVerified" INTEGER NOT NULL,
  "image" TEXT,
  "createdAt" DATE NOT NULL,
  -- Also the last time they used the app, to the day.
  "updatedAt" DATE NOT NULL
);

CREATE TABLE "session" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "expiresAt" DATE NOT NULL,
  -- No use on its own: whoever presents it must also have the server's signature on it.
  "token" TEXT NOT NULL UNIQUE,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL,
  -- Always empty, like the browser below.
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE
);
CREATE INDEX "session_userId_idx" ON "session" ("userId");

CREATE TABLE "account" (
  "id" TEXT NOT NULL PRIMARY KEY,
  -- The provider's permanent id for the person.
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  "accessToken" TEXT,
  -- Only Apple's, encrypted: deleting an account has to revoke it.
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" DATE,
  "refreshTokenExpiresAt" DATE,
  "scope" TEXT,
  "password" TEXT,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);
CREATE INDEX "account_userId_idx" ON "account" ("userId");
-- Ours, not the library's: two sign-ins at the same moment cannot make two people of one.
CREATE UNIQUE INDEX account_by_provider ON "account" ("providerId", "accountId");

CREATE TABLE "verification" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expiresAt" DATE NOT NULL,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);
CREATE INDEX "verification_identifier_idx" ON "verification" ("identifier");

-- The rest is ours.

-- One row for each email sent, to limit how many one address gets. Only a hash of the address.
CREATE TABLE sent_codes (
  address_hash TEXT NOT NULL,
  sent_at INTEGER NOT NULL
);
CREATE INDEX sent_codes_by_address ON sent_codes (address_hash, sent_at);

-- Replaces `links`. Only links made by hand.
CREATE TABLE registration_links (
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  registration_id INTEGER NOT NULL REFERENCES registrations (id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, registration_id)
);
CREATE INDEX registration_links_by_registration ON registration_links (registration_id);

-- Replaces `access_requests`.
CREATE TABLE join_requests (
  user_id TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  year INTEGER NOT NULL,
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, year)
);

-- Replaces `devices.session`. Signing out leaves the phone registered for announcements.
ALTER TABLE devices ADD COLUMN session_id TEXT REFERENCES "session" ("id") ON DELETE SET NULL;
CREATE INDEX devices_by_session_id ON devices (session_id);

-- Every address in the old tables was proven with a code. MIN, because accounts now have one.
INSERT INTO "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
SELECT users.id, '', MIN(emails.email), 1,
  strftime('%Y-%m-%dT%H:%M:%fZ', users.created_at / 1000.0, 'unixepoch'),
  strftime('%Y-%m-%dT%H:%M:%fZ', users.last_seen_at / 1000.0, 'unixepoch')
FROM users JOIN emails ON emails.user_id = users.id
GROUP BY users.id;

INSERT INTO registration_links (user_id, registration_id)
SELECT user_id, registration_id FROM links WHERE user_id IN (SELECT "id" FROM "user");

INSERT INTO join_requests (user_id, year, name, message, status, created_at)
SELECT user_id, year, name, message, status, created_at FROM access_requests
WHERE user_id IN (SELECT "id" FROM "user");

-- No second copy of anyone's address is left behind. Deleting a user deletes the rest.
DELETE FROM users;
DELETE FROM sign_in_codes;
