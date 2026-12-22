-- Match the active session predicate; expired and revoked tokens still fail normal checks.
CREATE INDEX IF NOT EXISTS auth_live_token_lookup
  ON auth_sessions(access_token_hash, created_at DESC) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS inbox_latest_unread
  ON communication_inbox(institution_id, profile_id, updated_at DESC, last_message_id DESC)
  WHERE NOT is_archived AND is_unread AND unread_count>0 AND NOT is_muted;
CREATE INDEX IF NOT EXISTS attendance_month_active
  ON attendance_sessions(institution_id, attendance_date, campus_id) WHERE is_active;
CREATE INDEX IF NOT EXISTS staff_contacts_primary_lookup ON staff_contacts(mobile_primary);
CREATE INDEX IF NOT EXISTS profile_default_lookup
  ON auth_profiles(institution_id,account_id,is_default DESC,updated_at DESC) WHERE is_active;
ALTER TABLE ops_samples ADD COLUMN IF NOT EXISTS pool_stats jsonb;
