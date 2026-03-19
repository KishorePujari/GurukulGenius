CREATE TABLE IF NOT EXISTS auth_password_reset_approval_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  mobile TEXT NOT NULL,
  identity_type TEXT CHECK (identity_type IN ('STUDENT_ADMISSION', 'STAFF_EMPLOYEE')),
  identity_value TEXT,
  date_of_birth DATE,
  request_reason TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  review_notes TEXT,
  requested_payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by_account_id UUID REFERENCES auth_accounts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_pwd_reset_approval_lookup
  ON auth_password_reset_approval_requests (institution_id, status, requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_auth_pwd_reset_approval_mobile
  ON auth_password_reset_approval_requests (institution_id, mobile, requested_at DESC);
