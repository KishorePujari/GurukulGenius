import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';
import {env} from '../config.js';

export type Job=Scope & {id:string;owner:string|null;due:string|null;last:string|null;escalated:boolean;notified:boolean;today:string};

export async function claim(c:Client,scope?:Scope,home:boolean|'teacher'=false){
  const clock=home==='teacher'?'h.teacher_check':home?'h.next_check':'p.support_check';
  const row=(await c.query(`SELECT p.id,p.section,p.subject,p.student,p.institution_id AS "institutionId",p.campus_id AS "campusId",p.year_id AS "yearId",
    p.counsellor AS owner,p.next_followup::text AS due,p.support_milestone AS last,
    p.escalated_at IS NOT NULL AS escalated,p.support_notified AS notified,
    (now() AT TIME ZONE 'Asia/Kolkata')::date::text AS today
    FROM planning_interventions p JOIN institutions i ON i.id=p.institution_id AND i.is_active AND i.code<>$1
      AND i.launch_state NOT IN ('SUSPENDED','ARCHIVED')
    JOIN campuses cp ON cp.institution_id=p.institution_id AND cp.id=p.campus_id AND cp.is_active
    JOIN institution_academic_years y ON y.institution_id=p.institution_id AND y.id=p.year_id AND y.is_active
    JOIN students st ON st.institution_id=p.institution_id AND st.campus_id=p.campus_id AND st.id=p.student AND st.is_active AND NOT st.soft_deleted
    ${home?'JOIN intervention_home h ON h.institution_id=p.institution_id AND h.campus_id=p.campus_id AND h.plan=p.id':''}
    WHERE p.closed_at IS NULL AND ${clock}<=now()
      AND ($2::uuid IS NULL OR (p.institution_id=$2 AND p.campus_id=$3 AND p.year_id=$4))
      AND EXISTS(SELECT FROM student_academic_details d WHERE d.institution_id=p.institution_id AND d.campus_id=p.campus_id
        AND d.academic_year_id=p.year_id AND d.campus_course_section_id=p.section AND d.student_id=p.student AND d.is_active AND d.is_current)
    ORDER BY ${clock},p.id LIMIT 1 FOR UPDATE OF p SKIP LOCKED`,
    [env.DEMO_INSTITUTION_CODE,scope?.institutionId,scope?.campusId,scope?.yearId])).rows[0];
  return row as (Job & import('./interventions.js').Context)|undefined;
}
const keys=(j:Job)=>[j.institutionId,j.campusId,j.yearId,j.id];
const where='institution_id=$1 AND campus_id=$2 AND year_id=$3 AND id=$4 AND closed_at IS NULL';
export async function escalate(c:Client,j:Job,key:string){
  await c.query(`WITH updated AS (
    UPDATE planning_interventions SET escalated_at=now(),version=version+1 WHERE ${where} AND escalated_at IS NULL RETURNING *
  ) INSERT INTO planning_support_events(institution_id,campus_id,year_id,section,subject,student,plan,revision,operation,owner,due,note)
  SELECT $1,$2,$3,section,subject,student,id,version,'escalate',counsellor,next_followup,
    pgp_sym_encrypt('Follow-up overdue. Management review requested.',$5) FROM updated`,[...keys(j),key]);
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,'SUPPORT_AUTO_ESCALATION','SUCCESS','ACADEMICS',$2,now())`,
    [j.institutionId,{campusId:j.campusId,yearId:j.yearId,plan:j.id}]);
}
export async function complete(c:Client,j:Job,last:string|null,next:string|null,notified:boolean){
  await c.query(`UPDATE planning_interventions SET support_milestone=$5,support_check=($6::date+time '08:00') AT TIME ZONE 'Asia/Kolkata',
    support_notified=$7 WHERE ${where}`,[...keys(j),last,next,notified]);
}
export async function retry(c:Client,j:Job){
  await c.query(`UPDATE planning_interventions SET support_check=now()+interval '30 minutes' WHERE ${where}`,keys(j));
}
export async function profiles(c:Client,s:Scope,owner:string|null){
  return (await c.query(`SELECT DISTINCT p.id FROM auth_profiles p JOIN auth_accounts a ON a.id=p.account_id
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active
    WHERE p.institution_id=$1 AND p.is_active AND p.profile_type NOT IN ('STUDENT','PARENT')
      AND (p.campus_id IS NULL OR p.campus_id=$2 OR EXISTS(SELECT FROM auth_profile_campuses pc
        WHERE pc.profile_id=p.id AND pc.campus_id=$2 AND pc.is_active))
      AND (($3::uuid IS NULL AND r.role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL','CHAIRMAN_FOUNDER'))
        OR ($3 IS NOT NULL AND p.profile_type='STAFF' AND EXISTS(SELECT FROM staff st JOIN staff_contacts sc ON sc.staff_id=st.id
          WHERE st.id=$3 AND st.institution_id=$1 AND (sc.mobile_primary=a.mobile OR sc.mobile_lookup=contact_index(a.mobile)))))`,
    [s.institutionId,s.campusId,owner])).rows as {id:string}[];
}
