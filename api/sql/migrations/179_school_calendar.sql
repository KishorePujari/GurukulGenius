CREATE TABLE IF NOT EXISTS school_calendar_days (
 institution_id uuid NOT NULL,campus_id uuid NOT NULL,academic_year_id uuid NOT NULL,
 school_date date NOT NULL, working boolean NOT NULL,pattern smallint NOT NULL CHECK(pattern BETWEEN 0 AND 6),
 published_version integer NOT NULL,
 PRIMARY KEY(institution_id,campus_id,academic_year_id,school_date),
 FOREIGN KEY(institution_id,campus_id,academic_year_id) REFERENCES academic_schedules ON DELETE CASCADE
);

CREATE OR REPLACE FUNCTION refresh_school_calendar(inst uuid,campus uuid,yr uuid) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
 DELETE FROM school_calendar_days WHERE institution_id=inst AND campus_id=campus AND academic_year_id=yr;
 INSERT INTO school_calendar_days(institution_id,campus_id,academic_year_id,school_date,working,pattern,published_version)
 SELECT inst,campus,yr,d.dt,
   coalesce(exception.kind='Working',(s.published->'days') @> jsonb_build_array(extract(dow FROM d.dt)::int)),
   coalesce(exception.pattern,extract(dow FROM d.dt)::int),s.published_version
 FROM academic_schedules s
 JOIN institution_academic_years y ON y.id=s.academic_year_id AND y.institution_id=inst
 CROSS JOIN LATERAL generate_series(0,y.end_date-y.start_date) n
 CROSS JOIN LATERAL (SELECT y.start_date+n AS dt) d
 LEFT JOIN LATERAL (
   SELECT e->>'kind' AS kind,(e->>'pattern')::int AS pattern
   FROM jsonb_array_elements(s.published->'events') e
   WHERE e->>'kind' IN ('Working','Holiday','Vacation')
     AND d.dt BETWEEN (e->>'from')::date AND (e->>'to')::date LIMIT 1
 ) exception ON true
 WHERE s.institution_id=inst AND s.campus_id=campus AND s.academic_year_id=yr AND s.published IS NOT NULL;
END $$;

CREATE OR REPLACE FUNCTION publish_school_calendar() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' OR OLD.published_version IS DISTINCT FROM NEW.published_version OR OLD.published IS DISTINCT FROM NEW.published THEN
   PERFORM refresh_school_calendar(NEW.institution_id,NEW.campus_id,NEW.academic_year_id);
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS school_calendar_publish ON academic_schedules;
CREATE TRIGGER school_calendar_publish AFTER INSERT OR UPDATE OF published_version,published ON academic_schedules
 FOR EACH ROW EXECUTE FUNCTION publish_school_calendar();

CREATE OR REPLACE FUNCTION resize_school_calendar() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM refresh_school_calendar(s.institution_id,s.campus_id,s.academic_year_id)
 FROM academic_schedules s WHERE s.institution_id=NEW.institution_id AND s.academic_year_id=NEW.id AND s.published IS NOT NULL;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS school_calendar_resize ON institution_academic_years;
CREATE TRIGGER school_calendar_resize AFTER UPDATE OF start_date,end_date ON institution_academic_years
 FOR EACH ROW WHEN (OLD.start_date IS DISTINCT FROM NEW.start_date OR OLD.end_date IS DISTINCT FROM NEW.end_date)
 EXECUTE FUNCTION resize_school_calendar();
SELECT refresh_school_calendar(institution_id,campus_id,academic_year_id)
 FROM academic_schedules WHERE published IS NOT NULL;
