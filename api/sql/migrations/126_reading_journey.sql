CREATE TABLE IF NOT EXISTS lms_reading_progress (
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,year_id uuid NOT NULL,section uuid NOT NULL,subject uuid NOT NULL,
 student uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,item uuid NOT NULL,
 revision integer NOT NULL DEFAULT 1, progress jsonb NOT NULL,updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(institution_id,campus_id,year_id,section,subject,student,item),
 FOREIGN KEY(institution_id,campus_id,year_id,section,subject,item)
 REFERENCES lms_items(institution_id,campus_id,year_id,section,subject,id) ON DELETE CASCADE
);
