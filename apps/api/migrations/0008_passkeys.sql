-- Passkeys, so people can sign in with Face ID, Touch ID or a screen lock. See docs/accounts.md.
-- Only a public key is kept: the private half never leaves the person's devices.
-- The library's table, exactly as its plugin defines it. test/auth-schema.test.ts checks that.
CREATE TABLE "passkey" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT,
  "publicKey" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  "credentialID" TEXT NOT NULL,
  "counter" INTEGER NOT NULL,
  "deviceType" TEXT NOT NULL,
  "backedUp" INTEGER NOT NULL,
  "transports" TEXT,
  "createdAt" DATE,
  "aaguid" TEXT
);
CREATE INDEX "passkey_userId_idx" ON "passkey" ("userId");
-- Unique, which the library leaves to us: two accounts must never share one.
CREATE UNIQUE INDEX "passkey_credentialID_idx" ON "passkey" ("credentialID");
