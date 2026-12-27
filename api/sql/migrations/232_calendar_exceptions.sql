ALTER TABLE school_calendar_days ADD COLUMN closes_at time;
CREATE TABLE school_section_days (
 institution_id uuid NOT NULL, campus_id uuid NOT NULL, academic_year_id uuid NOT NULL,
 school_date date NOT NULL, section_id uuid NOT NULL, working boolean NOT NULL,
 pattern smallint NOT NULL CHECK(pattern BETWEEN 0 AND 6), closes_at time,
 PRIMARY KEY(institution_id,campus_id,academic_year_id,school_date,section_id),
 FOREIGN KEY(institution_id,campus_id,academic_year_id,school_date)
 REFERENCES school_calendar_days ON DELETE CASCADE
);

-- Keep the existing publication and academic-year resize triggers. Materialize
-- only exceptions to the campus calendar, not one full calendar per class.
CREATE OR REPLACE FUNCTION refresh_school_calendar(inst uuid,campus uuid,yr uuid) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
 plan jsonb;
 revision integer;
 first_day date;
 last_day date;
BEGIN
 DELETE FROM school_calendar_days WHERE institution_id=inst AND campus_id=campus AND academic_year_id=yr;
 SELECT s.published,s.published_version,y.start_date,y.end_date INTO plan,revision,first_day,last_day
 FROM academic_schedules s JOIN institution_academic_years y ON y.institution_id=inst AND y.id=s.academic_year_id
 WHERE s.institution_id=inst AND s.campus_id=campus AND s.academic_year_id=yr;
 IF plan IS NULL THEN RETURN; END IF;
 INSERT INTO school_calendar_days(institution_id,campus_id,academic_year_id,school_date,working,pattern,published_version,closes_at)
 SELECT inst,campus,yr,dt,coalesce(x.e->>'kind'='Working',plan->'days' @> jsonb_build_array(extract(dow FROM dt)::int)),
   coalesce((x.e->>'pattern')::int,extract(dow FROM dt)::int),revision,(x.e->>'cutoff')::time
 FROM generate_series(0,last_day-first_day) n CROSS JOIN LATERAL (SELECT first_day+n AS dt) dates
 LEFT JOIN LATERAL (
   SELECT e FROM jsonb_array_elements(plan->'events') e
   WHERE NOT (e ? 'sections') AND e->>'kind'<>'Event' AND dt BETWEEN (e->>'from')::date AND (e->>'to')::date
   ORDER BY (e->>'category'='Emergency') DESC NULLS LAST LIMIT 1
 ) x ON true;

 INSERT INTO school_section_days
 SELECT DISTINCT ON (d.school_date,section) inst,campus,yr,d.school_date,section::uuid,e->>'kind'='Working',
   coalesce((e->>'pattern')::int,extract(dow FROM d.school_date)::int),(e->>'cutoff')::time
 FROM jsonb_array_elements(plan->'events') e CROSS JOIN LATERAL jsonb_array_elements_text(e->'sections') section
 JOIN school_calendar_days d ON d.institution_id=inst AND d.campus_id=campus AND d.academic_year_id=yr
 WHERE e->>'kind'<>'Event' AND d.school_date BETWEEN (e->>'from')::date AND (e->>'to')::date
 AND NOT EXISTS(SELECT FROM jsonb_array_elements(plan->'events') g WHERE g->>'category'='Emergency'
   AND NOT (g ? 'sections') AND d.school_date BETWEEN (g->>'from')::date AND (g->>'to')::date)
 ORDER BY d.school_date,section,(e->>'category'='Emergency') DESC NULLS LAST;
END $$;
