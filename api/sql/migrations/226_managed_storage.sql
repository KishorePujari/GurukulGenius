CREATE TABLE storage_policies (
 institution_id uuid PRIMARY KEY REFERENCES institutions ON DELETE CASCADE,
 quota_mb integer CHECK(quota_mb BETWEEN 1 AND 10000000),
 warning_percent integer NOT NULL DEFAULT 80 CHECK(warning_percent BETWEEN 1 AND 100),
 retention_days integer NOT NULL DEFAULT 30 CHECK(retention_days BETWEEN 1 AND 3650),
 upload_mb integer NOT NULL DEFAULT 12 CHECK(upload_mb BETWEEN 1 AND 12),
 video boolean NOT NULL DEFAULT true,version integer NOT NULL DEFAULT 0
);
CREATE TABLE storage_objects (
 institution_id uuid REFERENCES institutions ON DELETE CASCADE,
 digest text CHECK(digest ~ '^[0-9a-f]{64}$'),
 provider text NOT NULL CHECK(provider IN ('LOCAL_FS','R2','S3')),
 bucket text NOT NULL, bytes integer NOT NULL CHECK(bytes>0),thumb_bytes integer NOT NULL DEFAULT 0,
 mime text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,digest)
);
CREATE TABLE storage_links (
 institution_id uuid NOT NULL, campus_id uuid, path text NOT NULL, digest text NOT NULL,
 kind text NOT NULL, original_bytes integer NOT NULL,created_by uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 detached_at timestamptz,
 PRIMARY KEY(institution_id,path),
 FOREIGN KEY(institution_id,digest) REFERENCES storage_objects,
 FOREIGN KEY(institution_id,campus_id) REFERENCES campuses(institution_id,id)
);
CREATE INDEX storage_references ON storage_links(institution_id,digest);
CREATE TABLE storage_tickets (
 id uuid PRIMARY KEY, institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 profile_id uuid NOT NULL,kind text NOT NULL,record_id uuid NOT NULL,bytes integer NOT NULL CHECK(bytes BETWEEN 1 AND 12582912),
 mime text NOT NULL,bucket text NOT NULL,expires timestamptz NOT NULL DEFAULT now()+interval '10 minutes'
);
CREATE INDEX storage_expiry ON storage_tickets(expires);
CREATE INDEX storage_pending ON storage_tickets(institution_id,profile_id);
