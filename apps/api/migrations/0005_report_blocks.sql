-- Who each device blocked. See docs/reports.md. Only adds to what is there, so the previous
-- version keeps working.

-- Both are hashes of device keys, as in reports.author.
CREATE TABLE report_blocks (
  blocker TEXT NOT NULL,
  blocked TEXT NOT NULL,
  PRIMARY KEY (blocker, blocked)
);
