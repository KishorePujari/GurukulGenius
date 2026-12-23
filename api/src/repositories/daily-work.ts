import type {Client} from './people-import.js';

export async function approvalCounts(c:Client,institution:string,campuses:string[],leave:boolean){
  const result=await c.query(`WITH staff_scope AS (
    SELECT id FROM staff WHERE institution_id=$1 AND primary_campus_id=ANY($2::uuid[]) AND NOT soft_deleted)
    SELECT (SELECT count(*) FROM staff_qualification_change_requests WHERE status='PENDING' AND staff_id IN (SELECT id FROM staff_scope)) AS qualifications,
      (SELECT count(*) FROM staff_experience_change_requests WHERE status='PENDING' AND staff_id IN (SELECT id FROM staff_scope)) AS experiences,
      (SELECT count(*) FROM staff_leave_requests WHERE $3 AND institution_id=$1 AND status='PENDING' AND staff_id IN (SELECT id FROM staff_scope)) AS leaves`,
    [institution,campuses,leave]);
  const {qualifications,experiences,leaves}=result.rows[0];
  return {qCount:Number(qualifications),eCount:Number(experiences),lCount:Number(leaves)};
}
import type {Schedule} from '../services/schedule-rules.js';

export async function teacherDay(c:Client,institution:string,account:string,campuses:string[],planning:boolean,timetable:boolean){
  return (await c.query(`WITH clock AS (SELECT now() AT TIME ZONE 'Asia/Kolkata' AS local_time),
    identity AS (SELECT DISTINCT st.id FROM staff st JOIN staff_contacts sc ON sc.staff_id=st.id
      JOIN auth_accounts a ON a.id=$2 AND a.is_active AND NOT a.is_locked
        AND (sc.mobile_primary=a.mobile OR sc.mobile_lookup=contact_index(a.mobile))
      WHERE st.institution_id=$1 AND st.is_active AND NOT st.soft_deleted)
    SELECT i.id AS teacher,cp.id AS campus,y.id AS year,local_time::date::text AS day,
      to_char(local_time,'HH24:MI') AS time,CASE WHEN $5 THEN s.published END AS plan,
      CASE WHEN $4 THEN ARRAY(SELECT jsonb_build_object('section',l.section,'subject',l.subject,
        'period',l.period,'topic',l.topic,'state',l.state) FROM planning_lessons l
        WHERE l.institution_id=$1 AND l.campus_id=cp.id AND l.year_id=y.id AND l.teacher=i.id
        AND l.day=local_time::date AND l.state<>'Cancelled') ELSE '{}'::jsonb[] END AS lessons
    FROM identity i CROSS JOIN clock JOIN campuses cp ON cp.institution_id=$1 AND cp.is_active
      AND cp.id=ANY($3::uuid[])
    JOIN institution_academic_years y ON y.institution_id=$1 AND y.is_active AND local_time::date BETWEEN y.start_date AND y.end_date
    LEFT JOIN academic_schedules s ON s.institution_id=$1 AND s.campus_id=cp.id AND s.academic_year_id=y.id
    WHERE (SELECT count(*) FROM identity)=1 AND NOT EXISTS(SELECT FROM staff_leave_requests r
      WHERE r.institution_id=$1 AND r.staff_id=i.id AND r.status='APPROVED' AND local_time::date BETWEEN r.from_date AND r.to_date)`,
    [institution,account,campuses,planning,timetable])).rows as TeacherDay[];
}
export type TeacherDay={teacher:string;campus:string;year:string;day:string;time:string;plan:Schedule|null;
  lessons:{section:string;subject:string;period:number;topic:string;state:string}[]};
