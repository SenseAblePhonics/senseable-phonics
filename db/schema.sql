-- SenseAble Phonics member area — D1 (SQLite) schema.
-- Applied with: wrangler d1 execute senseable-members --remote --file db/schema.sql

CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wp_id INTEGER,                                -- old WordPress user ID (kept for the record)
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT,
  legacy_login TEXT,                            -- old WordPress username, still accepted at sign-in
  pass_hash TEXT,
  hash_scheme TEXT NOT NULL DEFAULT 'pbkdf2',   -- 'pbkdf2' | 'phpass' | 'none'
  role TEXT NOT NULL DEFAULT 'member',          -- 'member' | 'admin'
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

CREATE INDEX IF NOT EXISTS idx_sessions_member ON sessions(member_id);
CREATE INDEX IF NOT EXISTS idx_password_resets_member ON password_resets(member_id);
CREATE INDEX IF NOT EXISTS idx_members_legacy_login ON members(legacy_login COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_members_stripe_sub ON members(stripe_subscription_id);
