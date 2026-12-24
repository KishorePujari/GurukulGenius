CREATE TABLE offline_workflow_receipts (
  institution_id uuid NOT NULL,
  campus_id uuid NOT NULL,
  profile_id uuid NOT NULL,
  request_id uuid NOT NULL,
  operation text NOT NULL,
  digest text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (institution_id,campus_id,profile_id,request_id)
);
CREATE INDEX offline_workflow_expiry ON offline_workflow_receipts(accepted_at);
