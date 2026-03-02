CREATE TABLE IF NOT EXISTS user_task_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES auth_accounts(id),
  institution_id UUID NOT NULL REFERENCES institutions(id),
  task_type VARCHAR(80) NOT NULL,
  is_done BOOLEAN NOT NULL DEFAULT FALSE,
  snooze_until TIMESTAMPTZ NULL,
  done_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (account_id, institution_id, task_type)
);

CREATE INDEX IF NOT EXISTS idx_user_task_states_account_institution
  ON user_task_states(account_id, institution_id);

CREATE INDEX IF NOT EXISTS idx_user_task_states_snooze
  ON user_task_states(snooze_until);
