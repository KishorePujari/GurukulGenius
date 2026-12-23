CREATE TABLE IF NOT EXISTS student_document_settings (
 institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
 cards boolean NOT NULL DEFAULT false,
 bonafide boolean NOT NULL DEFAULT false,
 transfer boolean NOT NULL DEFAULT false,
 signer text NOT NULL DEFAULT 'Authorised signatory',
 PRIMARY KEY(institution_id,campus_id)
);
CREATE SEQUENCE IF NOT EXISTS student_document_serial;
ALTER TABLE student_events
 ADD COLUMN IF NOT EXISTS document_no bigint,
 ADD COLUMN IF NOT EXISTS revoked_at timestamptz,
 ADD COLUMN IF NOT EXISTS revoked_by uuid REFERENCES auth_profiles,
 ADD COLUMN IF NOT EXISTS revocation text;
UPDATE student_events SET document_no=nextval('student_document_serial')
 WHERE kind IN ('Transfer','Study','Bonafide','ID Card') AND document_no IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS student_document_number ON student_events(document_no) WHERE document_no IS NOT NULL;
CREATE INDEX IF NOT EXISTS student_document_lookup ON student_events(institution_id,campus_id,student_id,kind,document_no DESC)
 WHERE document_no IS NOT NULL AND revoked_at IS NULL;
