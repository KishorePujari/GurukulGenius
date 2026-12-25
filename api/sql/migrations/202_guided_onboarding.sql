-- Before provisioning, the owning institution is the operator's company tenant.
CREATE TABLE onboarding_drafts (
  id uuid PRIMARY KEY,
  institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
  campus_id uuid REFERENCES campuses ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES auth_accounts ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES auth_profiles ON DELETE CASCADE,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  payload bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX onboarding_drafts_owner ON onboarding_drafts
  (institution_id,profile_id,account_id,updated_at DESC,id);
