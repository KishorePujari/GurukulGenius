import { db } from '../db.js';
import { SetupConflict } from './onboarding.js';
import type { Client } from './people-import.js';
import type { TenantAccessProfile } from '../services/tenant-access-service.js';
import type { Schedule,Absence } from '../services/schedule-rules.js';
import type {Policy,Policies} from '../services/teaching-policy.js';

export type Scope={institutionId:string;campusId:string;yearId:string};
const keys=(s:Scope)=>[s.institutionId,s.campusId,s.yearId];

export async function schools(actor:TenantAccessProfile) {
  return (await db.query(`SELECT id,name,code FROM institutions WHERE (id=$1 OR $2) AND is_active
    AND launch_state NOT IN ('SUSPENDED','ARCHIVED') ORDER BY name`,[actor.tenantId,actor.isCompanyRole])).rows;
}

export async function wards(id:string,actor:TenantAccessProfile,client:Client=db):Promise<Array<{
  studentId:string;fullName:string;campusId:string;
}>> {
  return (await familyWards(id,actor,client)).map(({studentId,fullName,campusId})=>({studentId,fullName,campusId}));
}

export async function linkedStudentIdsForProfile(id:string,actor:TenantAccessProfile) {
  return (await familyWards(id,actor)).map(w=>w.studentId);
}

export async function familyWards(id:string,actor:TenantAccessProfile,client:Client=db):Promise<Array<{
  studentId:string;fullName:string;campusId:string;admissionNumber:string;
}>> {
  if (actor.tenantId!==id || !['PARENT','STUDENT'].includes(actor.roleCode)) return [];
  return (await client.query(`SELECT st.id AS "studentId",st.full_name AS "fullName",st.campus_id AS "campusId",
      coalesce(st.admission_number,'-') AS "admissionNumber"
    FROM students st JOIN auth_accounts a ON a.id=$2
    JOIN campuses c ON c.institution_id=st.institution_id AND c.id=st.campus_id AND c.is_active
    WHERE st.institution_id=$1 AND st.is_active AND NOT st.soft_deleted AND a.is_active AND NOT a.is_locked
      AND ($4::uuid IS NULL OR st.campus_id=$4) AND (
      ($3='STUDENT' AND (st.student_mobile=a.mobile OR st.import_mobile_lookup=contact_index(a.mobile))) OR ($3='PARENT' AND EXISTS (
        SELECT FROM student_parents p WHERE p.student_id=st.id AND
          (p.mobile_number=a.mobile OR p.mobile_lookup=contact_index(a.mobile)))))
    ORDER BY st.full_name,st.id`,[id,actor.accountId,actor.roleCode,actor.campusId])).rows;
}

export async function options(id:string,actor:TenantAccessProfile,student?:string,client:Client=db) {
  const family=['STUDENT','PARENT'].includes(actor.roleCode);
  const restricted=actor.roleCode==='CAMPUS_ADMIN' && !actor.isCompanyRole;
  const campuses=(await client.query(`SELECT c.id,c.name FROM campuses c JOIN institutions i ON i.id=c.institution_id
    WHERE i.id=$1 AND i.is_active AND i.launch_state NOT IN ('SUSPENDED','ARCHIVED') AND c.is_active AND (
      (NOT $2 AND c.id=ANY($3::uuid[]) AND (NOT $4 OR c.id=$5 OR EXISTS (
        SELECT FROM auth_profile_campuses m WHERE m.profile_id=$6 AND m.campus_id=c.id AND m.is_active)))
      OR ($2 AND i.id=$10 AND ($5::uuid IS NULL OR c.id=$5) AND EXISTS(
        SELECT FROM students st JOIN auth_accounts a ON a.id=$7 AND a.is_active AND NOT a.is_locked
        WHERE st.institution_id=i.id AND st.campus_id=c.id AND st.is_active AND NOT st.soft_deleted
        AND ($8::uuid IS NULL OR st.id=$8) AND (
          ($9='STUDENT' AND (st.student_mobile=a.mobile OR st.import_mobile_lookup=contact_index(a.mobile))) OR ($9='PARENT' AND EXISTS(
            SELECT FROM student_parents p WHERE p.student_id=st.id AND
              (p.mobile_number=a.mobile OR p.mobile_lookup=contact_index(a.mobile)))))))
    ) ORDER BY c.name`,[id,family,actor.allowedCampusIds,restricted,actor.campusId,actor.profileId,actor.accountId,student,actor.roleCode,actor.tenantId])).rows;
  const years=(await client.query(`SELECT id,display_name AS name,start_date::text AS start,end_date::text AS end,is_current AS current
    FROM institution_academic_years WHERE institution_id=$1 AND is_active ORDER BY is_current DESC,start_date DESC`,[id])).rows;
  return {campuses,years};
}

export async function publishedCalendar(c:Client,s:Scope,since:number) {
  const result=await c.query(`SELECT a.published_version AS version,
      CASE WHEN a.published_version<>$4 THEN a.published->'events' END AS events,
      CASE WHEN a.published_version<>$4 THEN a.published->'days' END AS days,
      r.snapshot->'events' AS previous
    FROM academic_schedules a LEFT JOIN academic_schedule_revisions r
      ON r.institution_id=a.institution_id AND r.campus_id=a.campus_id
      AND r.academic_year_id=a.academic_year_id AND r.version=$4 AND r.version<a.published_version
    WHERE a.institution_id=$1 AND a.campus_id=$2 AND a.academic_year_id=$3 AND a.published IS NOT NULL`,
    [...keys(s),since]);
  return result.rows[0] as {version:number;events:Schedule['events']|null;days:number[]|null;
    previous:Schedule['events']|null}|undefined;
}

export async function load(c:Client,s:Scope,lock=false,optional=false) {
  const params=keys(s);
  if (lock) await c.query('SELECT id FROM institutions WHERE id=$1 FOR UPDATE',[s.institutionId]);
  const row=(await c.query(`SELECT y.start_date::text AS start,y.end_date::text AS end,coalesce(a.version,0) AS version,
      a.draft,a.published,a.published_version AS "publishedVersion",a.generator_settings AS settings
    FROM institution_academic_years y JOIN campuses cp ON cp.institution_id=y.institution_id AND cp.id=$2 AND cp.is_active
    LEFT JOIN academic_schedules a ON a.institution_id=y.institution_id AND a.campus_id=cp.id AND a.academic_year_id=y.id
    WHERE y.institution_id=$1 AND y.id=$3 AND y.is_active`,params)).rows[0];
  if (!row && !optional) throw new SetupConflict('Select an active campus and academic year.');
  return row;
}

type StaffScope=Pick<Scope,'institutionId'|'campusId'>;
export async function teachersAt(c:Client,s:StaffScope,teacher?:string){
  return (await c.query(`SELECT st.id,st.full_name AS name,coalesce(nullif(st.employee_code,''),st.staff_unique_id) AS code,e.employment_type='VISITING' AS visiting,
    p.policy,coalesce(p.version,0) AS version FROM staff st JOIN staff_employment e ON e.staff_id=st.id
    LEFT JOIN teacher_availability p ON p.institution_id=st.institution_id AND p.campus_id=$2 AND p.staff_id=st.id
    WHERE st.institution_id=$1 AND st.is_active AND NOT st.soft_deleted AND e.staff_category='TEACHING'
    AND ($3::uuid IS NULL OR st.id=$3)
    AND e.employment_status IN ('ACTIVE','ON_LEAVE') AND (st.primary_campus_id=$2 OR EXISTS (
      SELECT FROM staff_campus_assignments m WHERE m.staff_id=st.id AND m.campus_id=$2 AND m.is_active)) ORDER BY name`,
    [s.institutionId,s.campusId,teacher])).rows as {id:string;name:string;code:string;visiting:boolean;policy:Policy|null;version:number}[];
}

export async function policies(c:Client,s:StaffScope):Promise<Policies>{
  const staff=await teachersAt(c,s);
  return new Map(staff.filter(t=>t.policy||t.visiting).map(t=>[t.id,{windows:[],...t.policy,visiting:t.visiting}]));
}

export async function employeeWindows(c:Client,s:StaffScope,teacher:string){
  return (await c.query(`SELECT academic_year_id AS "yearId",year_name AS name,version,
    start_date::text AS start,end_date::text AS end,windows FROM employee_teaching_windows
    WHERE institution_id=$1 AND campus_id=$2 AND staff_id=$3 ORDER BY start_date DESC`,
    [s.institutionId,s.campusId,teacher])).rows;
}

export async function updateEmployeeWindows(c:Client,s:Scope,actor:TenantAccessProfile,teacher:string,
  version:number,windows:NonNullable<Schedule['teachingHours']>){
  const row=await load(c,s,true);
  const prior:NonNullable<Schedule['teachingHours']>=row.draft?.teachingHours??[];
  if(row.version!==version||!prior.some(w=>w.teacher===teacher))
    throw new SetupConflict('Schedule changed. Reopen the teacher before saving.');
  if(windows.some(w=>w.from<row.start||w.to>row.end||w.from>w.to||w.start>=w.end))
    throw new SetupConflict('Check the times and dates within the selected academic year.');
  const teachingHours=[...prior.filter(w=>w.teacher!==teacher),...windows];
  if(teachingHours.length>500)throw new SetupConflict('Too many teaching windows for this year.');
  await persist(c,s,actor,{...row.draft,teachingHours},false,version+1);
}

export async function saveHours(c:Client,s:StaffScope,actor:TenantAccessProfile,teacher:string,version:number,policy:Policy){
  await c.query('SELECT id FROM institutions WHERE id=$1 FOR UPDATE',[s.institutionId]);
  const [staff]=await teachersAt(c,s,teacher);
  if(!staff||staff.version!==version)throw new SetupConflict('Teacher unavailable or hours changed. Reopen the teacher.');
  if(staff.visiting&&!policy.windows.length)throw new SetupConflict('Add teaching hours for this visiting teacher.');
  await c.query(`INSERT INTO teacher_availability(institution_id,campus_id,staff_id,policy,version,updated_by)
    VALUES($1,$2,$3,$4,1,$5) ON CONFLICT(institution_id,campus_id,staff_id) DO UPDATE
    SET policy=$4,version=teacher_availability.version+1,updated_by=$5,updated_at=now()`,
    [s.institutionId,s.campusId,teacher,policy,actor.profileId]);
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,'TEACHER_HOURS_UPDATED','SUCCESS','ACADEMICS',$4,now())`,
    [s.institutionId,actor.accountId,actor.profileId,JSON.stringify({campusId:s.campusId,teacher,version:version+1})]);
}

export async function references(c:Client,s:Scope,asOf?:string) {
  const sections=(await c.query(`SELECT cs.id,k.course_name||' / '||cs.section_name AS name,k.id AS course
    FROM campus_course_offerings o JOIN campus_course_sections cs ON cs.campus_course_offering_id=o.id AND cs.campus_id=o.campus_id AND cs.is_active
    JOIN institution_courses k ON k.id=o.course_id AND k.institution_id=o.institution_id AND k.is_active
    WHERE o.institution_id=$1 AND o.campus_id=$2 AND o.academic_year_id=$3 AND o.is_active AND o.is_enabled ORDER BY name`,keys(s))).rows;
  const teachers=(await teachersAt(c,s)).map(({id,name})=>({id,name}));
  const subjects=(await c.query(`SELECT sub.id,sub.subject_name AS name,m.course_id AS course,m.timetable_target AS target
    FROM institution_subjects sub LEFT JOIN institution_course_subject_map m ON m.institution_subject_id=sub.id AND m.institution_id=sub.institution_id AND m.is_active
    WHERE sub.institution_id=$1 AND sub.is_active ORDER BY name`,[s.institutionId])).rows;
  const assignments=(await c.query(`SELECT a.campus_course_section_id AS section,a.staff_id AS teacher,a.institution_subject_id AS subject
    FROM class_section_staff_assignments a WHERE a.institution_id=$1 AND a.campus_course_section_id=ANY($2::uuid[])
    AND ($3::date IS NULL OR $3 BETWEEN coalesce(a.valid_from,$3) AND coalesce(a.valid_to,$3))
    AND a.is_active AND a.institution_subject_id IS NOT NULL
    UNION SELECT a.campus_course_section_id,a.staff_id,a.institution_subject_id
    FROM staff_teaching_assignments a JOIN staff st ON st.id=a.staff_id AND st.institution_id=$1
    AND ($3::date IS NULL OR $3 BETWEEN coalesce(a.valid_from,$3) AND coalesce(a.valid_to,$3))
    WHERE a.campus_course_section_id=ANY($2::uuid[]) AND a.is_active AND a.institution_subject_id IS NOT NULL`,
    [s.institutionId,sections.map((r:{id:string})=>r.id),asOf??null])).rows;
  return {sections,teachers,subjects,assignments} as {
    sections:{id:string;name:string;course:string}[];teachers:{id:string;name:string}[];
    subjects:{id:string;name:string;course:string|null}[];assignments:{section:string;teacher:string;subject:string}[]};
}

export async function availability(c:Client,s:Scope,includeOthers=true) {
  const leave=(await c.query(`SELECT l.staff_id AS teacher,l.from_date::text AS "from",l.to_date::text AS "to",'00:00' AS start,'24:00' AS end
    FROM staff_leave_requests l JOIN institution_academic_years y ON y.institution_id=l.institution_id AND y.id=$2
    WHERE l.institution_id=$1 AND l.status='APPROVED' AND l.from_date<=y.end_date AND l.to_date>=y.start_date`,
    [s.institutionId,s.yearId])).rows as Absence[];
  const others=includeOthers?(await c.query(`SELECT a.published,y.start_date::text AS start,y.end_date::text AS end
    FROM academic_schedules a JOIN institution_academic_years y ON y.id=a.academic_year_id AND y.institution_id=a.institution_id
    JOIN institution_academic_years own ON own.id=$3 AND own.institution_id=a.institution_id
    WHERE a.institution_id=$1 AND (a.campus_id<>$2 OR a.academic_year_id<>$3) AND a.published IS NOT NULL
      AND y.is_active AND y.start_date<=own.end_date AND y.end_date>=own.start_date`,keys(s))).rows:[];
  return {leave,others:others as {published:Schedule;start:string;end:string}[],
    ...includeOthers?{rules:await policies(c,s)}:{}};
}

export async function history(s:Scope,client:Client=db) {
  return (await client.query(`SELECT a.version,a.published_at AS date,p.display_name AS author,
      jsonb_array_length(a.snapshot->'slots') AS slots,jsonb_array_length(a.snapshot->'cover') AS substitutions
    FROM academic_schedule_revisions a JOIN auth_profiles p ON p.id=a.published_by
    WHERE a.institution_id=$1 AND a.campus_id=$2 AND a.academic_year_id=$3 ORDER BY version DESC LIMIT 20`,keys(s))).rows;
}

export async function persist(c:Client,s:Scope,actor:TenantAccessProfile,plan:Schedule,publish:boolean,version:number,settings?:object) {
  const data=[...keys(s),version,JSON.stringify(plan),actor.profileId];
  await c.query(`INSERT INTO academic_schedules(institution_id,campus_id,academic_year_id,version,draft,updated_by,published_version,published)
    VALUES($1,$2,$3,$4,$5,$6,CASE WHEN $7 THEN $4::int END,CASE WHEN $7 THEN $5::jsonb END)
    ON CONFLICT(institution_id,campus_id,academic_year_id) DO UPDATE SET version=$4,draft=$5,updated_by=$6,updated_at=now(),
    published_version=CASE WHEN $7 THEN $4 ELSE academic_schedules.published_version END,
    published=CASE WHEN $7 THEN $5 ELSE academic_schedules.published END`,[...data,publish]);
  if(settings)await c.query(`UPDATE academic_schedules SET generator_settings=$4
    WHERE institution_id=$1 AND campus_id=$2 AND academic_year_id=$3`,[...keys(s),settings]);
  if (publish) await c.query(`INSERT INTO academic_schedule_revisions(institution_id,campus_id,academic_year_id,version,snapshot,published_by)
    VALUES($1,$2,$3,$4,$5,$6)`,data);
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','ACADEMICS',$5,now())`,[s.institutionId,actor.accountId,actor.profileId,
    publish?'TIMETABLE_PUBLISHED':'TIMETABLE_DRAFT',JSON.stringify({campusId:s.campusId,yearId:s.yearId,version})]);
}

export async function coverAudience(c:Client,s:Scope,teachers:string[]){
  return (await c.query(`SELECT DISTINCT p.id,pref.is_enabled AS preference
    FROM staff st JOIN staff_contacts sc ON sc.staff_id=st.id
    JOIN auth_accounts a ON (sc.mobile_primary=a.mobile OR sc.mobile_lookup=contact_index(a.mobile))
      AND a.is_active AND NOT a.is_locked
    JOIN auth_profiles p ON p.account_id=a.id AND p.institution_id=$1 AND p.is_active AND p.profile_type='STAFF'
      AND (p.campus_id=$2 OR p.campus_id IS NULL OR EXISTS(SELECT FROM auth_profile_campuses pc
        WHERE pc.profile_id=p.id AND pc.campus_id=$2 AND pc.is_active))
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active AND r.role_code='TEACHER'
    JOIN rbac_permissions perm ON perm.permission_code='timetable.view' AND perm.is_active
    LEFT JOIN rbac_role_permissions rp ON rp.role_id=r.id AND rp.permission_id=perm.id AND rp.is_active
    LEFT JOIN rbac_institution_role_permissions ip ON ip.institution_id=$1 AND ip.role_id=r.id
      AND ip.permission_id=perm.id AND ip.is_active
    LEFT JOIN user_notification_preferences pref ON pref.account_id=a.id AND pref.profile_id=p.id
      AND pref.notification_code='TIMETABLE_COVER'
    WHERE st.institution_id=$1 AND st.id=ANY($3::uuid[]) AND st.is_active AND NOT st.soft_deleted
      AND (st.primary_campus_id=$2 OR EXISTS(SELECT FROM staff_campus_assignments m
        WHERE m.staff_id=st.id AND m.campus_id=$2 AND m.is_active))
      AND coalesce(ip.is_allowed,rp.is_active,false)
      AND NOT EXISTS(SELECT FROM auth_account_permission_overrides o WHERE o.account_id=a.id
        AND o.permission_id=perm.id AND upper(o.effect)='REVOKE' AND (o.institution_id IS NULL OR o.institution_id=$1)
        AND (o.valid_from IS NULL OR o.valid_from<=now()) AND (o.valid_until IS NULL OR o.valid_until>=now()))`,
    [s.institutionId,s.campusId,teachers])).rows as {id:string;preference:boolean|null}[];
}

export async function personal(c:Client,s:Scope,actor:TenantAccessProfile,student?:string) {
  const sections=(await c.query(`SELECT d.campus_course_section_id AS id,d.student_id FROM student_academic_details d
    JOIN students st ON st.id=d.student_id AND st.institution_id=d.institution_id AND st.is_active AND NOT st.soft_deleted
    JOIN auth_accounts a ON a.id=$4
    WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.academic_year_id=$3 AND d.is_active AND d.is_current
    AND ($5::uuid IS NULL OR st.id=$5) AND (($6='STUDENT' AND (st.student_mobile=a.mobile OR st.import_mobile_lookup=contact_index(a.mobile))) OR
      ($6='PARENT' AND EXISTS(SELECT FROM student_parents p WHERE p.student_id=st.id AND
      (p.mobile_number=a.mobile OR p.mobile_lookup=contact_index(a.mobile)))))`,
    [...keys(s),actor.accountId,student,actor.roleCode])).rows;
  const staff=(await c.query(`SELECT st.id FROM staff st JOIN staff_contacts sc ON sc.staff_id=st.id
    JOIN auth_accounts a ON a.id=$2 AND (a.mobile=sc.mobile_primary OR sc.mobile_lookup=contact_index(a.mobile))
    WHERE st.institution_id=$1 AND st.is_active AND NOT st.soft_deleted`,[s.institutionId,actor.accountId])).rows;
  return {students:sections.map((r:{student_id:string})=>r.student_id),sections:new Set(sections.map((r:{id:string})=>r.id)),staff:new Set(staff.map((r:{id:string})=>r.id))};
}

export async function homework(s:Scope,sections:string[],students:string[],date:string,end:string,client:Client=db) {
  return (await client.query(`SELECT id,title,section_id AS section,subject_id AS subject,
    due_at IS NULL AS undated,(COALESCE(due_at,assigned_at) AT TIME ZONE 'Asia/Kolkata')::date::text AS date FROM homework h
    WHERE EXISTS(SELECT FROM homework_audience r WHERE r.institution_id=$1 AND r.homework_id=h.id AND r.student_id=ANY($7::uuid[])) AND institution_id=$1 AND campus_id=$2 AND academic_year_id=$3 AND section_id=ANY($4::uuid[])
    AND status='PUBLISHED' AND is_active AND (COALESCE(due_at,assigned_at) AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $5 AND $6 ORDER BY COALESCE(due_at,assigned_at)`,
    [...keys(s),sections,date,end,students])).rows;
}
