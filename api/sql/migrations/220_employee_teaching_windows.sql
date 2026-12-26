-- Expose existing draft restrictions by employee without rewriting published schedules.
CREATE VIEW employee_teaching_windows AS
SELECT a.institution_id,a.campus_id,a.academic_year_id,s.id AS staff_id,
       y.display_name AS year_name,y.start_date,y.end_date,a.version,
       jsonb_agg(w.item ORDER BY w.pos) AS windows
FROM academic_schedules a
JOIN institution_academic_years y ON y.institution_id=a.institution_id AND y.id=a.academic_year_id AND y.is_active
JOIN campuses c ON c.institution_id=a.institution_id AND c.id=a.campus_id
CROSS JOIN LATERAL jsonb_array_elements(a.draft->'teachingHours') WITH ORDINALITY AS w(item,pos)
JOIN staff s ON s.institution_id=a.institution_id AND s.id::text=w.item->>'teacher'
GROUP BY a.institution_id,a.campus_id,a.academic_year_id,s.id,y.display_name,y.start_date,y.end_date,a.version;
