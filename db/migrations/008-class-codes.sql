-- Teacher class join codes. One class per teacher.
-- Apply with:
--   wrangler d1 execute senseable-members --remote --file db/migrations/008-class-codes.sql

CREATE TABLE IF NOT EXISTS classes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL UNIQUE REFERENCES members(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  join_code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  program TEXT NOT NULL DEFAULT 'basic',
  joining INTEGER NOT NULL DEFAULT 1,           -- 1 = new children can join, 0 = sign-in only
  created_at TEXT NOT NULL
);
