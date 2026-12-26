import type {Client} from './people-import.js';
import {SetupConflict} from './onboarding.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';

export async function snapshot(c:Client,id:string,ids:string[]):Promise<Record<string,any>[]>{
  return (await c.query(`WITH sites AS (
    SELECT id,name,setup_stage AS stage,setup_revision AS revision FROM campuses
    WHERE institution_id=$1 AND id=ANY($2::uuid[]) AND is_active
  ), yr AS (SELECT id FROM institution_academic_years WHERE institution_id=$1 AND is_active AND is_current),
  classes AS (
    SELECT o.id,o.campus_id,k.course_name,EXISTS(SELECT FROM institution_course_subject_map m
      JOIN institution_subjects s ON s.id=m.institution_subject_id AND s.institution_id=$1 AND s.is_active
      WHERE m.course_id=k.id AND m.institution_id=$1 AND m.is_active) AS mapped
    FROM campus_course_offerings o JOIN yr ON yr.id=o.academic_year_id
    JOIN institution_courses k ON k.id=o.course_id AND k.institution_id=$1 AND k.is_active
    JOIN sites ON sites.id=o.campus_id WHERE o.institution_id=$1 AND o.is_active AND o.is_enabled
  ), sections AS (
    SELECT k.campus_id,k.course_name||' / '||s.section_name AS label,
      NOT EXISTS(SELECT FROM class_section_staff_assignments a JOIN staff t ON t.id=a.staff_id
        AND t.institution_id=$1 AND t.is_active AND NOT t.soft_deleted WHERE a.institution_id=$1
        AND a.campus_course_section_id=s.id AND a.is_active AND (a.valid_to IS NULL OR a.valid_to>=current_date))
      AND NOT EXISTS(SELECT FROM staff_teaching_assignments a JOIN staff t ON t.id=a.staff_id
        AND t.institution_id=$1 AND t.is_active AND NOT t.soft_deleted WHERE a.campus_course_section_id=s.id
        AND a.is_active AND (a.valid_to IS NULL OR a.valid_to>=current_date)) AS missing
    FROM classes k JOIN campus_course_sections s ON s.campus_course_offering_id=k.id AND s.campus_id=k.campus_id AND s.is_active
  ), enrolled AS (
    SELECT d.campus_id,count(DISTINCT st.id)::int AS students,
      count(DISTINCT st.id) FILTER(WHERE NOT EXISTS(SELECT FROM student_parents p WHERE p.student_id=st.id))::int AS missing
    FROM student_academic_details d JOIN yr ON yr.id=d.academic_year_id JOIN sites ON sites.id=d.campus_id
    JOIN students st ON st.id=d.student_id AND st.institution_id=$1 AND st.is_active AND NOT st.soft_deleted
    WHERE d.institution_id=$1 AND d.is_current AND d.is_active GROUP BY d.campus_id
  )
  SELECT b.*, (SELECT id FROM yr LIMIT 1) AS year,
    EXISTS(SELECT FROM classes WHERE campus_id=b.id) AS classes,
    ARRAY(SELECT course_name FROM classes WHERE campus_id=b.id AND NOT mapped ORDER BY 1) AS unmapped,
    EXISTS(SELECT FROM sections WHERE campus_id=b.id) AS sections,
    ARRAY(SELECT label FROM sections WHERE campus_id=b.id AND missing ORDER BY 1) AS unstaffed,
    EXISTS(SELECT FROM staff t JOIN staff_employment e ON e.staff_id=t.id WHERE t.institution_id=$1
      AND t.is_active AND NOT t.soft_deleted AND e.staff_category='TEACHING' AND e.employment_status IN ('ACTIVE','ON_LEAVE')
      AND (t.primary_campus_id=b.id OR EXISTS(SELECT FROM staff_campus_assignments a WHERE a.staff_id=t.id AND a.campus_id=b.id AND a.is_active))) AS teachers,
    coalesce(e.students,0) AS students,coalesce(e.missing,0) AS missing,
    EXISTS(SELECT FROM academic_schedules a JOIN yr ON yr.id=a.academic_year_id WHERE a.institution_id=$1 AND a.campus_id=b.id AND a.published IS NOT NULL) AS timetable,
    EXISTS(SELECT FROM fee_plans f JOIN yr ON yr.id=f.year_id WHERE f.institution_id=$1 AND f.campus_id=b.id AND f.transfer_id IS NULL) AS fees,
    coalesce((SELECT jsonb_object_agg(task,jsonb_build_object('owner',owner_id,'due',due,'late',due<current_date,
      'until',deferred_until,'reason',reason,'skip',reason IS NOT NULL AND (deferred_until IS NULL OR deferred_until>=current_date)))
      FROM campus_setup_tasks WHERE institution_id=$1 AND campus_id=b.id),'{}') AS tasks
    FROM sites b LEFT JOIN enrolled e ON e.campus_id=b.id ORDER BY b.name,b.id`,[id,ids])).rows;
}

export async function owners(c:Client,id:string,site:string){
  return (await c.query(`SELECT DISTINCT p.id,p.display_name AS name FROM auth_profiles p
    JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked AND NOT a.force_password_change
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active AND pr.is_primary
    JOIN roles r ON r.id=pr.role_id AND r.is_active
    WHERE p.institution_id=$1 AND p.is_active AND (r.role_code='SUPER_ADMIN' OR
      (r.role_code='CAMPUS_ADMIN' AND (EXISTS(SELECT FROM auth_profile_campuses m WHERE m.profile_id=p.id AND m.campus_id=$2 AND m.is_active)
        OR (p.campus_id=$2 AND NOT EXISTS(SELECT FROM auth_profile_campuses m WHERE m.profile_id=p.id))))) ORDER BY name`,[id,site])).rows;
}

export async function change(c:Client,a:TenantAccessProfile,id:string,site:string,revision:number,
  action:string,stage:string,t?:{key:string;owner?:string;due?:string;reason?:string;until?:string}){
  const r=await c.query(`UPDATE campuses SET setup_revision=setup_revision+1,setup_stage=$4
    WHERE institution_id=$1 AND id=$2 AND setup_revision=$3 AND is_active`,[id,site,revision,stage]);
  if(!r.rowCount)throw new SetupConflict('Setup changed. Refresh before continuing.');
  if(t){
    await c.query('DELETE FROM campus_setup_tasks WHERE institution_id=$1 AND campus_id=$2 AND task=$3',[id,site,t.key]);
    if(action!=='RESET'){
      const saved=await c.query(`INSERT INTO campus_setup_tasks(institution_id,campus_id,task,owner_id,due,reason,deferred_until,remind_at)
        SELECT $1,$2,$3,$4,$5,$6,$7,CASE WHEN $4::uuid IS NOT NULL THEN now() END
        WHERE coalesce($5::date,$7::date,current_date)>=current_date`,[id,site,t.key,t.owner,t.due,t.reason,t.until]);
      if(!saved.rowCount)throw new SetupConflict('Choose today or a later date.');
    }
  }
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json)
    VALUES($1,$2,$3,$4,'SUCCESS','ONBOARDING',$5)`,[id,a.accountId,a.profileId,'CAMPUS_SETUP_'+action,
    JSON.stringify({campusId:site,stage,revision,key:t?.key,owner:t?.owner,due:t?.due,until:t?.until})]);
}

export async function claim(c:Client){
  return (await c.query(`SELECT institution_id AS "institutionId",campus_id AS "campusId",owner_id AS "profileId",
    task,due::text AS due,due<current_date AS late FROM campus_setup_tasks
    WHERE remind_at<=now() ORDER BY remind_at LIMIT 1 FOR UPDATE SKIP LOCKED`)).rows[0];
}
export async function schedule(c:Client,j:NonNullable<Awaited<ReturnType<typeof claim>>>,again:boolean){
  await c.query(`UPDATE campus_setup_tasks SET remind_at=CASE WHEN $4::boolean THEN
    CASE WHEN due>current_date THEN due::timestamptz ELSE now()+interval '1 day' END END
    WHERE institution_id=$1 AND campus_id=$2 AND task=$3`,[j.institutionId,j.campusId,j.task,again]);
}
