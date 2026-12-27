import type {Client} from './people-import.js';
import type {TenantAccessProfile as Actor} from '../services/tenant-access-service.js';
import type {Layout} from '../services/dashboard.js';
import {effective,type Schedule} from '../services/schedule-rules.js';

export async function layouts(c:Client,a:Actor){
  const args=[a.tenantId,a.campusId,a.roleCode,a.profileId];
  return (await c.query(`SELECT d.layout,d.revision,p.layout AS personal FROM (SELECT 1) base
    LEFT JOIN LATERAL (SELECT layout,revision FROM dashboard_assignments
      WHERE institution_id=$1 AND (campus_id=$2 OR campus_id IS NULL) AND role_code=$3
      ORDER BY campus_id NULLS LAST LIMIT 1) d ON true
    LEFT JOIN dashboard_choices p ON p.institution_id=$1 AND p.campus_id IS NOT DISTINCT FROM $2
      AND p.role_code=$3 AND p.profile_id=$4 AND p.revision=coalesce(d.revision::text,'default')`,args)).rows[0] as
    {layout:Layout|null;revision:string|null;personal:Layout|null};
}
export async function choices(c:Client,a:Actor,layout:Layout|null,revision:string){
  if(!layout)await c.query(`DELETE FROM dashboard_choices WHERE institution_id=$1 AND profile_id=$2
    AND campus_id IS NOT DISTINCT FROM $3 AND role_code=$4`,[a.tenantId,a.profileId,a.campusId,a.roleCode]);
  else await c.query(`INSERT INTO dashboard_choices(institution_id,campus_id,role_code,profile_id,layout,revision)
    VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT ${a.campusId?
      '(institution_id,campus_id,profile_id,role_code) WHERE campus_id IS NOT NULL':
      '(institution_id,profile_id,role_code) WHERE campus_id IS NULL'} DO UPDATE SET layout=$5,revision=$6,
    updated_at=now() WHERE dashboard_choices.institution_id=$1`,[a.tenantId,a.campusId,a.roleCode,a.profileId,layout,revision]);
  await audit(c,a,'DASHBOARD_PERSONAL',a.roleCode,a.campusId,layout);
}
export async function assignmentList(c:Client,a:Actor,ids:string[],school:boolean){
  const roles=(await c.query('SELECT role_code AS code,role_name AS name FROM roles WHERE is_active ORDER BY role_name')).rows as {code:string;name:string}[];
  const assignments=(await c.query(`SELECT role_code AS "roleCode",campus_id AS "campusId",layout
    FROM dashboard_assignments WHERE institution_id=$1 AND (campus_id=ANY($2::uuid[]) OR ($3 AND campus_id IS NULL))`,
    [a.tenantId,ids,school])).rows;
  return {roles,assignments};
}
export async function assign(c:Client,a:Actor,role:string,campus:string|null,layout:Layout|null){
  const args=[a.tenantId,campus,role];
  if(!layout)await c.query(`DELETE FROM dashboard_assignments WHERE institution_id=$1 AND campus_id IS NOT DISTINCT FROM $2 AND role_code=$3`,args);
  else await c.query(`INSERT INTO dashboard_assignments(institution_id,campus_id,role_code,layout)
    VALUES($1,$2,$3,$4) ON CONFLICT ${campus?'(institution_id,campus_id,role_code) WHERE campus_id IS NOT NULL':'(institution_id,role_code) WHERE campus_id IS NULL'}
    DO UPDATE SET layout=$4,revision=gen_random_uuid(),updated_at=now()`,[...args,layout]);
  await audit(c,a,'DASHBOARD_ASSIGN',role,campus,layout);
}
async function audit(c:Client,a:Actor,event:string,role:string,campusId:string|null,layout:Layout|null){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json)
    VALUES($1,$2,$3,$4,'SUCCESS','DASHBOARD',$5)`,[a.tenantId,a.accountId,a.profileId,event,JSON.stringify({role,campusId,layout})]);
}

const today="(now() AT TIME ZONE 'Asia/Kolkata')::date";

// Called only with a linked child resolved via wards().
export async function familyPeriods(c:Client,institution:string,campusId:string,student:string){
  const rows=(await c.query(`SELECT d.campus_course_section_id AS section,d.academic_year_id AS year,
      a.published AS plan,(${today})::text AS day
    FROM student_academic_details d JOIN academic_schedules a ON a.institution_id=d.institution_id
      AND a.campus_id=d.campus_id AND a.academic_year_id=d.academic_year_id
    JOIN institution_academic_years y ON y.institution_id=d.institution_id AND y.id=d.academic_year_id
      AND y.is_active AND ${today} BETWEEN y.start_date AND y.end_date
    WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.student_id=$3 AND d.is_current
      AND d.is_active AND d.campus_course_section_id IS NOT NULL AND a.published IS NOT NULL`,
    [institution,campusId,student])).rows as {section:string;year:string;plan:Schedule;day:string}[];
  if(rows.length!==1)return [];
  const [{section,year,plan,day}]=rows;
  return effective(plan,day).flatMap(l=>l.kind==='Lesson'&&l.section===section?
    [{campusId,day,yearId:year,sectionId:section,subjectId:l.subject,period:l.period,room:l.room,
      start:l.start,end:l.end,topic:'',phase:'Scheduled',substitute:l.substitute}]:[]);
}
// Resolve only the teacher's selected periods, not a campus-wide staff or roster lookup.
export async function periodLabels(c:Client,institution:string,campus:string,
  periods:{yearId:string;sectionId:string;subjectId:string}[]){
  if(!periods.length)return [];
  const result=await c.query(`SELECT p.idx,k.course_name AS course,cs.section_name AS section,s.subject_name AS subject
    FROM unnest($3::uuid[],$4::uuid[],$5::uuid[]) WITH ORDINALITY AS p(year_id,section_id,subject_id,idx)
    JOIN campus_course_sections cs ON cs.id=p.section_id AND cs.campus_id=$2 AND cs.is_active
    JOIN campus_course_offerings o ON o.id=cs.campus_course_offering_id AND o.institution_id=$1
      AND o.campus_id=$2 AND o.academic_year_id=p.year_id AND o.is_active AND o.is_enabled
    JOIN institution_courses k ON k.id=o.course_id AND k.institution_id=$1 AND k.is_active
    JOIN institution_subjects s ON s.id=p.subject_id AND s.institution_id=$1 AND s.is_active`,
    [institution,campus,periods.map(p=>p.yearId),periods.map(p=>p.sectionId),periods.map(p=>p.subjectId)]);
  const labels:{course:string;section:string;subject:string}[]=[];
  for(const {idx,course,section,subject} of result.rows)labels[Number(idx)-1]={course,section,subject};
  return labels;
}

export async function summary(c:Client,a:Actor,campus:string,widget:string,student?:string){
  const ids=[a.tenantId,campus];
  const scope='institution_id=$1 AND campus_id=$2';
  const current='SELECT id FROM institution_academic_years WHERE institution_id=$1 AND is_current AND is_active';
  switch(widget){
    case 'students':return (await c.query(`SELECT count(*)::int AS count FROM students
      WHERE ${scope} AND is_active AND NOT soft_deleted`,ids)).rows[0];
    case 'library':return (await c.query(`SELECT count(*)::int AS count,count(*) FILTER(WHERE due<${today})::int AS overdue
      FROM library_loans WHERE ${scope} AND state='Issued'`,ids)).rows[0];
    case 'routes':return (await c.query(`SELECT count(*)::int AS count,count(t.id)::int AS active
      FROM transport_routes r LEFT JOIN transport_trips t ON t.institution_id=$1 AND t.campus_id=$2 AND t.route_id=r.id AND t.ended IS NULL
      WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.active AND $3::uuid IN(r.driver,r.attendant)`,[...ids,a.profileId])).rows[0];
    case 'fees':return (await c.query(`SELECT count(*)::int AS count,count(*) FILTER(WHERE p.due<${today})::int AS overdue
      FROM fee_invoices i JOIN fee_balances b ON b.institution_id=$1 AND b.campus_id=$2 AND b.invoice_id=i.id
      JOIN fee_plans p ON p.institution_id=$1 AND p.campus_id=$2 AND p.id=i.plan_id
      WHERE i.institution_id=$1 AND i.campus_id=$2 AND i.year_id IN (${current}) AND b.balance>0
      AND NOT b.cancelled AND (NOT p.special OR b.paid>0) AND ($3::uuid IS NULL OR i.student_id=$3)`,[...ids,student])).rows[0];
    case 'homework':return (await c.query(`SELECT count(*)::int AS count,min(due_at) AS next FROM homework h
      WHERE h.institution_id=$1 AND h.campus_id=$2 AND h.is_active AND h.status='PUBLISHED'
      AND h.due_at>=now() AND h.due_at<((${today}+7)::timestamp AT TIME ZONE 'Asia/Kolkata')
      AND EXISTS(SELECT FROM student_academic_details d WHERE d.institution_id=$1 AND d.campus_id=$2
        AND (h.recipients IS NULL OR d.student_id=ANY(h.recipients)) AND d.student_id=$3 AND d.is_active AND d.is_current AND d.campus_course_section_id=h.section_id
        AND d.academic_year_id=h.academic_year_id)`,[...ids,student])).rows[0];
    case 'lessons':return (await c.query(`SELECT count(*)::int AS count,count(*) FILTER(WHERE l.state='Completed')::int AS completed
      FROM planning_lessons l WHERE l.institution_id=$1 AND l.campus_id=$2 AND l.day=${today} AND l.state<>'Cancelled'
        AND l.teacher IN (SELECT st.id FROM staff st JOIN staff_contacts sc ON sc.staff_id=st.id
          JOIN auth_accounts u ON u.id=$3 AND (sc.mobile_primary=u.mobile OR sc.mobile_lookup=contact_index(u.mobile))
          WHERE st.institution_id=$1 AND st.is_active AND NOT st.soft_deleted)`,[...ids,a.accountId])).rows[0];
  }
}
