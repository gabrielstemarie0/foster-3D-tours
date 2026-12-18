-- Run once against the D1 database bound as DB (the same one Equationle uses is fine):
--   wrangler d1 execute <db-name> --remote --file=gibberish/schema.sql
CREATE TABLE IF NOT EXISTS gibberish_scores (
  day TEXT NOT NULL,      -- UTC date, YYYY-MM-DD
  pid TEXT NOT NULL,      -- random per-browser id, one score per day
  name TEXT NOT NULL,
  pts INTEGER NOT NULL,   -- total points, 0-300
  ms INTEGER NOT NULL,    -- total time spent, tie-breaker (lower is better)
  created INTEGER NOT NULL,
  PRIMARY KEY (day, pid)
);
CREATE INDEX IF NOT EXISTS gibberish_scores_day_pts ON gibberish_scores (day, pts DESC, ms);
