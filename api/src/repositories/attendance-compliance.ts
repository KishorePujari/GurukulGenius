import {db} from '../db.js';

export async function compliance(institutionId:string,campusIds:string[],month:{fromDate:string;toDate:string;dayCount:number},client:Pick<typeof db,'query'>=db){
  const out=await client.query(
    `WITH section_required AS (
     SELECT
         cco.id::text AS offering_id,
         cs.id AS section_id,
         cco.campus_id::text AS campus_id,
         cco.course_id::text AS course_id,
         COALESCE(
           (
             SELECT p.required_periods_per_day
             FROM section_attendance_policy_mappings spm
             JOIN attendance_policies p ON p.id = spm.policy_id
             WHERE spm.institution_id = cco.institution_id
               AND spm.campus_course_section_id = cs.id
               AND spm.is_active = TRUE
               AND spm.effective_from <= $4::date
               AND p.institution_id = cco.institution_id
               AND p.is_active = TRUE
             ORDER BY spm.effective_from DESC, spm.updated_at DESC
             LIMIT 1
           ),
           (
             SELECT p.required_periods_per_day
             FROM institution_courses ic
             JOIN attendance_policies p ON p.id = ic.attendance_policy_id
             WHERE ic.id = cco.course_id
               AND ic.institution_id = cco.institution_id
               AND p.is_active = TRUE
               AND p.institution_id = cco.institution_id
             LIMIT 1
           ),
           (
             SELECT p.required_periods_per_day
             FROM attendance_policies p
             WHERE p.institution_id = cco.institution_id
               AND p.is_active = TRUE
               AND (p.campus_id IS NULL OR p.campus_id = cco.campus_id)
               AND (p.course_id IS NULL OR p.course_id = cco.course_id)
             ORDER BY
               CASE WHEN p.campus_id IS NOT NULL THEN 0 ELSE 1 END,
               CASE WHEN p.course_id IS NOT NULL THEN 0 ELSE 1 END,
               p.updated_at DESC
             LIMIT 1
           ),
           1
         )::int AS required_periods
       FROM campus_course_sections cs
       JOIN campus_course_offerings cco ON cco.id = cs.campus_course_offering_id
       WHERE cco.institution_id = $1::uuid
         AND cs.is_active = TRUE
         AND cco.is_active = TRUE
         AND cco.campus_id = ANY($2::uuid[])
     ),
     assigned AS (
       SELECT DISTINCT
         a.staff_id::text AS staff_id,
         sr.section_id,
         sr.required_periods
       FROM class_section_staff_assignments a
       JOIN software_class_assignment_roles r ON r.id = a.software_role_id
       JOIN section_required sr ON sr.section_id = a.campus_course_section_id
       WHERE a.institution_id = $1::uuid
         AND a.is_active = TRUE
         AND r.is_active = TRUE
         AND r.role_type = 'GENERAL'
     ),
     expected AS (
       SELECT
         staff_id AS actor_key,
         SUM(required_periods * $3::int)::int AS expected_periods
       FROM assigned
       GROUP BY staff_id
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
