-- What someone tells the organizers about themselves when they ask to join.
-- Only adds to what is there, so the previous version keeps working.
-- Whether they registered, ride with someone who did, or are sponsored. Null from before this.
ALTER TABLE join_requests ADD COLUMN attending TEXT;
-- The name on that registration, or of whoever brings or sponsors them.
ALTER TABLE join_requests ADD COLUMN registered_as TEXT NOT NULL DEFAULT '';
