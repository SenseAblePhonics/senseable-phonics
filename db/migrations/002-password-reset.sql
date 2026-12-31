-- Password reset links sent by email.
-- Run once against the live database:
--   wrangler d1 execute senseable-members --remote --file db/migrations/002-password-reset.sql

CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,                  -- SHA-256 hex of the token in the email link
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_password_resets_member ON password_resets(member_id);
