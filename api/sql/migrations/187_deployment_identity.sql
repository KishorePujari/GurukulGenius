-- Infrastructure metadata only. A restored database retains its original environment.
CREATE TABLE deployment_identity (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  environment text NOT NULL CHECK(environment IN ('development','test','staging','production')),
  database_name text NOT NULL,
  bound_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO deployment_identity(environment,database_name)
VALUES(current_setting('gg.deploy_env'),current_database());
