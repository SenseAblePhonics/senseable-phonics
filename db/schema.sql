-- SenseAble Phonics member area — D1 (SQLite) schema.
-- Applied with: wrangler d1 execute senseable-members --remote --file db/schema.sql

CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wp_id INTEGER,                                -- old WordPress user ID (kept for the record)
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT,
  legacy_login TEXT,                            -- old WordPress username, still accepted at sign-in
  username TEXT,                                -- student login name (no email needed for children)
  pass_hash TEXT,
  hash_scheme TEXT NOT NULL DEFAULT 'pbkdf2',   -- 'pbkdf2' | 'phpass' | 'none'
  role TEXT NOT NULL DEFAULT 'parent',          -- 'parent' | 'teacher' | 'student' | 'admin'
  program TEXT NOT NULL DEFAULT 'basic',        -- 'basic' | 'mid' | 'advanced'
  added_by INTEGER REFERENCES members(id) ON DELETE SET NULL,
  plan TEXT NOT NULL DEFAULT 'free',            -- 'monthly' | 'annual' | 'free'
  plan_status TEXT NOT NULL DEFAULT 'free',     -- 'active' | 'past' | 'cancelled' | 'free'
  plan_started_at TEXT,
  wp_total_spent REAL NOT NULL DEFAULT 0,       -- what they paid on the old site
  progress TEXT NOT NULL DEFAULT '{}',          -- JSON: {letters:[], lessons:[], games:{}}
  created_at TEXT NOT NULL,
  last_login_at TEXT,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT
);

CREATE TABLE IF NOT EXISTS waitlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  plan TEXT NOT NULL DEFAULT 'either',          -- 'monthly' | 'annual' | 'either'
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,                  -- SHA-256 hex of the cookie token
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wp_id INTEGER,                                -- old lesson ID
  title TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,              -- course order
  section TEXT                                  -- old course section (e.g. "Lesson 1 - Alphabet")
);

CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,                  -- SHA-256 hex of the token in the email link
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS classroom_students (
  teacher_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (teacher_id, student_id)
);

CREATE TABLE IF NOT EXISTS family_links (
  parent_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (parent_id, student_id)
);

CREATE TABLE IF NOT EXISTS invites (
  token_hash TEXT PRIMARY KEY,                  -- SHA-256 hex of the token in the email link
  student_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  invited_by INTEGER REFERENCES members(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS classes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL UNIQUE REFERENCES members(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  join_code TEXT NOT NULL UNIQUE COLLATE NOCASE, -- 6 characters children type to join
  program TEXT NOT NULL DEFAULT 'basic',        -- starting program for new children
  joining INTEGER NOT NULL DEFAULT 1,           -- 1 = new children can join, 0 = sign-in only
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_member ON sessions(member_id);
CREATE INDEX IF NOT EXISTS idx_password_resets_member ON password_resets(member_id);
CREATE INDEX IF NOT EXISTS idx_members_legacy_login ON members(legacy_login COLLATE NOCASE);
CREATE UNIQUE INDEX IF NOT EXISTS idx_members_username ON members(username COLLATE NOCASE) WHERE username IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_members_stripe_sub ON members(stripe_subscription_id);
CREATE INDEX IF NOT EXISTS idx_classroom_students_student ON classroom_students(student_id);
CREATE INDEX IF NOT EXISTS idx_family_links_student ON family_links(student_id);
CREATE INDEX IF NOT EXISTS idx_invites_student ON invites(student_id);

CREATE TABLE IF NOT EXISTS login_attempts (
  login_key TEXT PRIMARY KEY,                   -- lowercase email or username that was tried
  count INTEGER NOT NULL DEFAULT 0,
  first_at TEXT NOT NULL,
  locked_until TEXT
);
