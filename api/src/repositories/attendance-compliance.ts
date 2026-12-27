import {db} from '../db.js';

export async function compliance(institutionId:string,campusIds:string[],month:{fromDate:string;toDate:string;dayCount:number},client:Pick<typeof db,'query'>=db){
  const out=await client.query(
    `WITH published AS MATERIALIZED (
       SELECT s.campus_id,s.academic_year_id,s.published
       FROM academic_schedules s
       WHERE s.institution_id=$1 AND s.campus_id=ANY($2::uuid[]) AND s.published IS NOT NULL
         AND (SELECT bool_and(f.is_enabled) FROM feature_flags f WHERE f.feature_code='TIMETABLE'
           AND ((f.scope_type='PRODUCT' AND f.scope_ref_id IS NULL)
             OR (f.scope_type='INSTITUTION' AND f.scope_ref_id=$1)
             OR (f.scope_type='CAMPUS' AND f.scope_ref_id=s.campus_id)))
     ), lessons AS MATERIALIZED (
       SELECT p.campus_id,p.academic_year_id,slot->>'section' AS section,
         (slot->>'end')::time AS finish,(slot->>'day')::int AS pattern,slot->>'teacher' AS teacher,slot->>'id' AS slot
       FROM published p CROSS JOIN LATERAL jsonb_array_elements(p.published->'slots') slot
       WHERE slot->>'kind'='Lesson'
     ), cover AS (
       SELECT campus_id,academic_year_id,c->>'slot' AS slot,c->>'teacher' AS teacher,(c->>'date')::date AS dt
       FROM published CROSS JOIN LATERAL jsonb_array_elements(published->'cover') c
     ), dates AS MATERIALIZED (
       SELECT o.campus_id,o.academic_year_id,cs.id AS section_id,o.course_id,ic.attendance_policy_id,
         $4::date+n AS dt,coalesce(x.pattern,d.pattern) AS pattern,
         CASE WHEN x.section_id IS NULL THEN d.closes_at ELSE x.closes_at END AS closes_at
       FROM campus_course_offerings o
       JOIN campus_course_sections cs ON cs.campus_course_offering_id=o.id AND cs.campus_id=o.campus_id AND cs.is_active
       JOIN institution_courses ic ON ic.id=o.course_id AND ic.institution_id=$1
       JOIN institution_academic_years y ON y.institution_id=$1 AND y.id=o.academic_year_id
       CROSS JOIN generate_series(0,$3::int-1) n
       LEFT JOIN published p ON p.campus_id=o.campus_id AND p.academic_year_id=y.id
       LEFT JOIN school_calendar_days d ON d.institution_id=$1 AND d.campus_id=p.campus_id
         AND d.academic_year_id=y.id AND d.school_date=$4::date+n
       LEFT JOIN school_section_days x ON x.institution_id=$1 AND x.campus_id=d.campus_id
         AND x.academic_year_id=y.id AND x.school_date=d.school_date AND x.section_id=cs.id
       WHERE o.institution_id=$1 AND o.campus_id=ANY($2::uuid[]) AND o.is_active AND o.is_enabled
         AND $4::date+n BETWEEN y.start_date AND y.end_date AND coalesce(x.working,d.working,true)
     ), assigned AS (
       SELECT DISTINCT d.campus_id,d.academic_year_id,d.pattern,d.section_id,d.dt,d.closes_at,
         p.attendance_mode,scheduled.section AS scheduled,
         CASE WHEN p.attendance_mode IN ('PERIODIC','EVERY_PERIOD') AND scheduled.section IS NOT NULL
           THEN NULL ELSE a.staff_id::text END AS staff_id,
         CASE WHEN p.attendance_mode IN ('DAILY','ONCE_DAILY') THEN 1
           WHEN p.attendance_mode='TWICE_DAILY' THEN CASE WHEN d.closes_at IS NULL THEN 2 ELSE 1 END
           WHEN p.attendance_mode IN ('PERIODIC','EVERY_PERIOD') AND scheduled.section IS NOT NULL THEN 0
           ELSE coalesce(p.required_periods_per_day,1) END AS periods
       FROM dates d LEFT JOIN class_section_staff_assignments a ON a.institution_id=$1 AND a.campus_course_section_id=d.section_id
         AND a.is_active AND (a.valid_from IS NULL OR a.valid_from<=d.dt) AND (a.valid_to IS NULL OR a.valid_to>=d.dt)
         AND EXISTS(SELECT FROM software_class_assignment_roles r WHERE r.id=a.software_role_id AND r.is_active AND r.role_type='GENERAL')
       LEFT JOIN (SELECT DISTINCT campus_id,academic_year_id,section FROM lessons) scheduled
         ON scheduled.campus_id=d.campus_id AND scheduled.academic_year_id=d.academic_year_id AND scheduled.section=d.section_id::text
       LEFT JOIN LATERAL (
         SELECT ap.attendance_mode,ap.required_periods_per_day FROM attendance_policies ap
         LEFT JOIN section_attendance_policy_mappings m ON m.institution_id=$1 AND m.policy_id=ap.id
           AND m.campus_course_section_id=d.section_id AND m.is_active AND m.effective_from<=d.dt
         WHERE ap.institution_id=$1 AND ap.is_active AND (ap.campus_id IS NULL OR ap.campus_id=d.campus_id)
           AND (ap.course_id IS NULL OR ap.course_id=d.course_id)
         ORDER BY m.effective_from DESC NULLS LAST,m.updated_at DESC NULLS LAST,(ap.id=d.attendance_policy_id) DESC,
           (ap.campus_id IS NOT NULL) DESC,(ap.course_id IS NOT NULL) DESC,ap.updated_at DESC LIMIT 1
       ) p ON TRUE
     ), duties AS (
       SELECT staff_id,periods FROM assigned WHERE staff_id IS NOT NULL
       UNION ALL
       SELECT coalesce(c.teacher,l.teacher),1 FROM assigned a
       JOIN lessons l ON l.campus_id=a.campus_id AND l.academic_year_id=a.academic_year_id
         AND l.section=a.scheduled AND l.pattern=a.pattern AND (a.closes_at IS NULL OR l.finish<=a.closes_at)
       LEFT JOIN cover c ON c.campus_id=l.campus_id AND c.academic_year_id=l.academic_year_id
         AND c.slot=l.slot AND c.dt=a.dt
       WHERE a.attendance_mode IN ('PERIODIC','EVERY_PERIOD')
     ), expected AS (
       SELECT staff_id AS actor_key,sum(periods)::int AS expected_periods FROM duties GROUP BY staff_id
     ),
     sessions AS MATERIALIZED (
       SELECT attendance_date,taken_by_staff_id,coalesce(taken_by_account_id,created_by,updated_by) account_id
       FROM attendance_sessions
       WHERE institution_id=$1 AND is_active AND attendance_date BETWEEN $4 AND $5 AND campus_id=ANY($2::uuid[])
     ),
     markers AS MATERIALIZED (
       SELECT m.account_id,aa.mobile,ap.display_name,sm.id,sm.full_name,sm.employee_code
       FROM (SELECT DISTINCT account_id FROM sessions WHERE account_id IS NOT NULL) m
       JOIN auth_accounts aa ON aa.id=m.account_id
       LEFT JOIN LATERAL (
         SELECT display_name FROM auth_profiles
         WHERE account_id=m.account_id AND institution_id=$1 AND is_active
         ORDER BY is_default DESC,updated_at DESC LIMIT 1
       ) ap ON TRUE
       LEFT JOIN LATERAL (
         SELECT st.id,st.full_name,st.employee_code
         FROM staff_contacts sc JOIN staff st ON st.id=sc.staff_id
         WHERE (sc.mobile_primary=aa.mobile OR sc.mobile_lookup=contact_index(aa.mobile))
           AND st.institution_id=$1 AND st.is_active AND NOT st.soft_deleted
           AND st.primary_campus_id=ANY($2::uuid[])
         ORDER BY st.updated_at DESC,st.id LIMIT 1
       ) sm ON TRUE
     ),
     actual AS (
       SELECT COALESCE(s.taken_by_staff_id::text,m.id::text,'acct:'||s.account_id::text) actor_key,
         MAX(COALESCE(m.full_name,m.display_name,m.mobile,'Unmapped Marker')) actor_name,
         MAX(COALESCE(NULLIF(m.employee_code,''),m.mobile,LEFT(s.account_id::text,8))) actor_code,
         count(*)::int actual_periods,count(DISTINCT s.attendance_date)::int marked_days
       FROM sessions s LEFT JOIN markers m ON m.account_id=s.account_id
       WHERE s.taken_by_staff_id IS NOT NULL OR s.account_id IS NOT NULL
       GROUP BY 1
     ),
     diagnostics AS (
       SELECT count(*)::int sessions,
         count(*) FILTER(WHERE taken_by_staff_id IS NULL AND account_id IS NULL)::int unmapped
       FROM sessions
     ),
     staff_base AS (
       SELECT actor_key FROM expected
       UNION
       SELECT actor_key FROM actual
     ), results AS (
     SELECT
       sb.actor_key AS staff_id,
       COALESCE(st.full_name, a.actor_name, '-') AS full_name,
       COALESCE(NULLIF(st.employee_code, ''), a.actor_code, '-') AS employee_code,
       COALESCE(e.expected_periods, 0) AS expected_periods,
       COALESCE(a.actual_periods, 0) AS actual_periods,
       COALESCE(a.marked_days, 0) AS marked_days,
       CASE
         WHEN COALESCE(e.expected_periods, 0) <= 0 THEN CASE WHEN COALESCE(a.actual_periods, 0) > 0 THEN 100 ELSE 0 END
         ELSE ROUND((COALESCE(a.actual_periods, 0)::numeric / e.expected_periods::numeric) * 100, 2)
       END AS compliance_percent
     FROM staff_base sb
     LEFT JOIN expected e ON e.actor_key = sb.actor_key
     LEFT JOIN actual a ON a.actor_key = sb.actor_key
     LEFT JOIN staff st ON st.institution_id=$1 AND st.id::text = sb.actor_key
     )
     SELECT d.sessions,d.unmapped,
       COALESCE((SELECT json_agg(r ORDER BY compliance_percent DESC,full_name,staff_id) FROM results r),'[]') AS rows
     FROM diagnostics d`,
    [institutionId,campusIds,month.dayCount,month.fromDate,month.toDate]
  );
  const {sessions,unmapped,rows}=out.rows[0];
  return {diagnostics:{sessions,mappedActors:sessions-unmapped,unmappedActors:unmapped},
    rows:rows as Array<Record<string,unknown>>};
}
