-- 060_auth_foundation_session_and_reset.sql
-- Foundation auth hardening:
-- 1) Separate refresh-token expiry from access-token expiry
-- 2) Password reset token table
-- 3) Safety indexes for auth session lifecycle

BEGIN;

ALTER TABLE auth_sessions
  ADD COLUMN IF NOT EXISTS refresh_expires_at TIMESTAMPTZ;

UPDATE auth_sessions
SET refresh_expires_at = COALESCE(refresh_expires_at, expires_at + INTERVAL '30 days')
WHERE refresh_expires_at IS NULL;

ALTER TABLE auth_sessions
  ALTER COLUMN refresh_expires_at SET DEFAULT NOW() + INTERVAL '30 days';

CREATE INDEX IF NOT EXISTS idx_auth_sessions_refresh_expires
  ON auth_sessions(refresh_expires_at);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_refresh_hash
  ON auth_sessions(refresh_token_hash);

CREATE TABLE IF NOT EXISTS auth_password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_password_reset_tokens_account
  ON auth_password_reset_tokens(account_id);

CREATE INDEX IF NOT EXISTS idx_auth_password_reset_tokens_expires
  ON auth_password_reset_tokens(expires_at);

CREATE INDEX IF NOT EXISTS idx_auth_password_reset_tokens_hash
  ON auth_password_reset_tokens(token_hash);

COMMIT;

