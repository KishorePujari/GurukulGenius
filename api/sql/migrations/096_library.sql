-- Preserve the product and tenant switches set by administrators.
INSERT INTO rbac_role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN rbac_permissions p
WHERE (p.permission_code IN ('library.view','library.manage') AND r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','LIBRARIAN'))
 OR (p.permission_code='library.view' AND r.role_code IN ('PRINCIPAL','VICE_PRINCIPAL','TEACHER','PARENT','STUDENT'))
ON CONFLICT(role_id,permission_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS library_titles(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,
 campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,title text NOT NULL,author text NOT NULL,isbn text,
 UNIQUE(institution_id,campus_id,id), UNIQUE(institution_id,campus_id,isbn)
);
CREATE INDEX IF NOT EXISTS library_title_search ON library_titles(institution_id,campus_id,lower(title),id);
CREATE TABLE IF NOT EXISTS library_copies(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL,campus_id uuid NOT NULL,title_id uuid NOT NULL,
 barcode text NOT NULL,shelf text NOT NULL,status text NOT NULL DEFAULT 'Active' CHECK(status IN ('Active','Damaged','Lost')),
 UNIQUE(institution_id,campus_id,barcode),UNIQUE(institution_id,campus_id,title_id,id),
 FOREIGN KEY(institution_id,campus_id,title_id) REFERENCES library_titles(institution_id,campus_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS library_policy(
 institution_id uuid NOT NULL REFERENCES institutions ON DELETE CASCADE,campus_id uuid NOT NULL REFERENCES campuses ON DELETE CASCADE,
 rules jsonb NOT NULL,PRIMARY KEY(institution_id,campus_id)
);
CREATE TABLE IF NOT EXISTS library_loans(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),institution_id uuid NOT NULL,campus_id uuid NOT NULL,
 title_id uuid NOT NULL,copy_id uuid,borrower uuid NOT NULL,kind text NOT NULL CHECK(kind IN ('Student','Staff')),
 state text NOT NULL CHECK(state IN ('Waiting','Cancelled','Issued','Returned')),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 issued date,due date,returned date,renewals integer NOT NULL DEFAULT 0,rules jsonb,
 fine bigint NOT NULL DEFAULT 0 CHECK(fine>=0),settlement text CHECK(settlement IN ('Paid','Waived')),note text,
 FOREIGN KEY(institution_id,campus_id,title_id) REFERENCES library_titles(institution_id,campus_id,id) ON DELETE CASCADE,
 FOREIGN KEY(institution_id,campus_id,title_id,copy_id) REFERENCES library_copies(institution_id,campus_id,title_id,id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS library_open_copy ON library_loans(institution_id,campus_id,copy_id) WHERE state='Issued';
CREATE UNIQUE INDEX IF NOT EXISTS library_open_title ON library_loans(institution_id,campus_id,kind,borrower,title_id) WHERE state IN ('Waiting','Issued');
CREATE INDEX IF NOT EXISTS library_queue ON library_loans(institution_id,campus_id,title_id,created_at,id) WHERE state='Waiting';
CREATE INDEX IF NOT EXISTS library_due ON library_loans(institution_id,campus_id,state,due);
CREATE INDEX IF NOT EXISTS library_member ON library_loans(institution_id,campus_id,kind,borrower);
