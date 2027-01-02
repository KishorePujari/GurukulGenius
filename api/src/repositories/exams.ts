import type { Client } from './people-import.js';
import type { Scope } from './timetable.js';
import type { Cycle } from '../services/exam-rules.js';
import type { TenantAccessProfile } from '../services/tenant-access-service.js';
import { SetupConflict } from './onboarding.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId,s.yearId];
const where='institution_id=$1 AND campus_id=$2 AND academic_year_id=$3';

export async function familyCycles(c:Client,s:Scope,sections:string[],student:string) {
  return (await c.query(`SELECT id,data->>'name' AS name,data->>'term' AS term,
    ARRAY(SELECT p - 'marks' - 'request' - 'status' - 'teacher'
      FROM jsonb_array_elements(data->'papers') WITH ORDINALITY AS papers(p,n) ORDER BY n) AS papers,
    CASE WHEN state='Published' AND EXISTS (
      SELECT FROM jsonb_array_elements(data->'students') person WHERE person->>'id'=$5::text
    ) THEN data->'results'->($5::text) END AS card
    FROM exam_cycles WHERE ${where} AND section_id=ANY($4::uuid[]) AND state IN ('Scheduled','Published')
    ORDER BY updated_at DESC,id LIMIT 25`,[...keys(s),sections,student])).rows as
    {id:string;name:string;term:string;papers:Cycle['papers'];card?:Cycle['results'][string]}[];
}

export async function list(c:Client,s:Scope) {
  return (await c.query(`SELECT id,version,state,section_id AS section,data->>'sectionName' AS "sectionName",
      data->>'name' AS name,data->>'term' AS term,data->>'type' AS type,
      ARRAY(SELECT DISTINCT p->>'teacher' FROM jsonb_array_elements(data->'papers') p) AS teachers
    FROM exam_cycles WHERE ${where} ORDER BY updated_at DESC`,keys(s))).rows as
    (Pick<Cycle,'id'|'version'|'state'|'section'|'sectionName'|'name'|'term'|'type'> & {teachers:string[]})[];
}
export async function get(c:Client,s:Scope,id:string) {
  const row=(await c.query(`SELECT data FROM exam_cycles WHERE ${where} AND id=$4`,[...keys(s),id])).rows[0];
  if (!row) throw new SetupConflict('Exam not found.');
  return row.data as Cycle;
}
export async function bookings(c:Client,s:Scope,id:string) {
  return (await c.query(`SELECT section_id AS section,p->>'date' AS date,p->>'start' AS start,p->>'end' AS end,
      p->>'teacher' AS teacher,p->>'room' AS room
    FROM exam_cycles CROSS JOIN LATERAL jsonb_array_elements(data->'papers') p
    WHERE ${where} AND id<>$4 AND state<>'Draft'`,[...keys(s),id])).rows;
}
export async function roster(c:Client,s:Scope,section:string) {
  return (await c.query(`SELECT DISTINCT st.id,st.full_name AS name,st.admission_number AS admission FROM student_academic_details d
    JOIN students st ON st.institution_id=d.institution_id AND st.id=d.student_id AND st.campus_id=d.campus_id
    WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.academic_year_id=$3 AND d.campus_course_section_id=$4
    AND d.is_active AND d.is_current AND st.is_active AND NOT st.soft_deleted ORDER BY name,st.id`,[...keys(s),section])).rows as Cycle['students'];
}
export async function recipients(c:Client,s:Scope,exam:Cycle) {
  return (await c.query(`SELECT DISTINCT p.id FROM auth_profiles p JOIN auth_accounts a ON a.id=p.account_id
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active
    WHERE p.is_active AND p.institution_id=$1 AND p.campus_id=$2 AND EXISTS (
      SELECT FROM students st WHERE st.institution_id=p.institution_id AND st.campus_id=p.campus_id
        AND st.id=ANY($3::uuid[]) AND st.is_active AND NOT st.soft_deleted AND (
        (r.role_code='STUDENT' AND (st.student_mobile=a.mobile OR st.import_mobile_lookup=contact_index(a.mobile))) OR (r.role_code='PARENT' AND EXISTS (
          SELECT FROM student_parents sp WHERE sp.student_id=st.id AND
          (sp.mobile_number=a.mobile OR sp.mobile_lookup=contact_index(a.mobile))))))`,
    [s.institutionId,s.campusId,exam.students.map(x=>x.id)])).rows.map((r:{id:string})=>r.id) as string[];
}
export async function recordExport(c:Client,s:Scope,actor:TenantAccessProfile,e:Cycle,studentId?:string) {
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,'EXAM_EXPORT','SUCCESS','EXAMS',$4,now())`,[s.institutionId,actor.accountId,actor.profileId,
    JSON.stringify({campusId:s.campusId,examId:e.id,version:e.version,studentId,section:!studentId})]);
}
export async function persist(c:Client,s:Scope,actor:TenantAccessProfile,e:Cycle,action:string,reason?:string) {
  e.version++;
  const args=[...keys(s),e.id,e.section,e.version,e.state,JSON.stringify(e)];
  const saved=await c.query(`INSERT INTO exam_cycles(institution_id,campus_id,academic_year_id,id,section_id,version,state,data)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT(id) DO UPDATE SET section_id=$5,version=$6,state=$7,data=$8,updated_at=now()
    WHERE exam_cycles.institution_id=$1 AND exam_cycles.campus_id=$2 AND exam_cycles.academic_year_id=$3
      AND exam_cycles.version=$6::integer-1`,args);
  if (!saved.rowCount) throw new SetupConflict('Refresh the exam before saving.');
  await c.query(`INSERT INTO exam_changes(institution_id,campus_id,exam_id,version,actor_id,action,reason,snapshot)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[s.institutionId,s.campusId,e.id,e.version,actor.profileId,action,reason,args[7]]);
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','EXAMS',$5,now())`,[s.institutionId,actor.accountId,actor.profileId,
    'EXAM_'+action.toUpperCase(),JSON.stringify({examId:e.id,version:e.version,campusId:s.campusId})]);
}
