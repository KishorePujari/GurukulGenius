ALTER TABLE auth_accounts
  ADD COLUMN IF NOT EXISTS force_password_change BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS force_password_change_set_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS force_password_change_reason TEXT NULL,
  ADD COLUMN IF NOT EXISTS password_state TEXT NOT NULL DEFAULT 'USER_SET',
  ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ NULL;

UPDATE auth_accounts
SET password_state = CASE
  WHEN COALESCE(force_password_change, FALSE) THEN 'INSTITUTION_DEFAULT'
  ELSE COALESCE(NULLIF(password_state, ''), 'USER_SET')
END
WHERE password_state IS NULL OR password_state = '';
