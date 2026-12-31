-- Billing + waitlist for new paid signups.
-- Run once against the live database:
--   wrangler d1 execute senseable-members --remote --file db/migrations/001-billing.sql

CREATE TABLE IF NOT EXISTS waitlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  plan TEXT NOT NULL DEFAULT 'either',          -- 'monthly' | 'annual' | 'either'
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

ALTER TABLE members ADD COLUMN stripe_customer_id TEXT;
ALTER TABLE members ADD COLUMN stripe_subscription_id TEXT;

CREATE INDEX IF NOT EXISTS idx_members_stripe_sub ON members(stripe_subscription_id);
