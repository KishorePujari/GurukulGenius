import { db } from '../db.js';
import type { Kind } from '../services/import-workbook.js';

export type Client = Pick<typeof db,'query'>;
export type Scope = {institutionId:string;campusId:string;kind:Kind;profileId:string;accountId:string};
export type Row = {line:number; values:string[]; section?:string; offering?:string; course?:string; year?:string;
  board?:string;registration?:import('./registration-answers.js').Submission;studentPhone?:string;role?:string};
const keys = (s:Scope)=>[s.institutionId,s.campusId,s.kind];

export async function campuses(institution:string,allowed:string[],campusProfile?:string,client:Client=db) {
  return (await client.query(`SELECT c.id,c.name,i.name AS school FROM campuses c
    JOIN institutions i ON i.id=c.institution_id WHERE c.institution_id=$1 AND c.id=ANY($2::uuid[])
    AND ($3::uuid IS NULL OR EXISTS (SELECT FROM auth_profiles p WHERE p.id=$3 AND p.institution_id=i.id AND p.is_active
      AND (p.campus_id=c.id OR EXISTS (SELECT FROM auth_profile_campuses m WHERE m.profile_id=p.id AND m.campus_id=c.id AND m.is_active))))
    AND c.is_active AND i.is_active AND i.launch_state NOT IN ('SUSPENDED','ARCHIVED') ORDER BY c.name`,[institution,allowed,campusProfile??null])).rows;
}

export async function context(client:Client,s:Scope,rows:Row[],lock:boolean,classOffering?:string) {
  const ids = [s.institutionId,s.campusId];
  const valid = await client.query(`SELECT i.name AS school,c.name FROM campuses c
    JOIN institutions i ON i.id=c.institution_id WHERE i.id=$1 AND c.id=$2 AND c.is_active AND i.is_active
    AND i.launch_state NOT IN ('SUSPENDED','ARCHIVED')`+(lock?' FOR UPDATE OF i,c':''),ids);
  if (!valid.rowCount) return null;
  const codes = rows.map(r=>r.values[0].toUpperCase());
  const staff = s.kind==='staff';
  const policies = staff ? [] : (await client.query(`WITH local_rules AS (
      SELECT * FROM student_field_policy_institution WHERE institution_id=$1 AND is_active
    ), defaults AS (SELECT * FROM student_field_policy_software WHERE is_active)
    SELECT field_key,coalesce(l.required_override,d.required,false) AS required,
      coalesce(l.visible_override,d.visible,true) AND coalesce(l.editable_override,d.editable,true) AS allowed
    FROM defaults d FULL JOIN local_rules l USING(field_key)
    UNION ALL SELECT b.field_key,b.required_override,coalesce(b.visible_override,true) AND coalesce(b.editable_override,true)
    FROM student_field_policy_board b JOIN institution_enabled_boards e ON e.board_id=b.board_id
      AND e.institution_id=b.institution_id AND e.is_enabled
    WHERE b.institution_id=$1 AND b.is_active`,[ids[0]])).rows;
  const taken = staff ? await client.query(`SELECT upper(employee_code) AS code,upper(staff_unique_id) AS uid
    FROM staff WHERE institution_id=$1 AND (upper(employee_code)=ANY($2) OR upper(staff_unique_id)=ANY($2))`,[ids[0],codes])
    : await client.query(`SELECT upper(admission_number) AS code FROM students
      WHERE institution_id=$1 AND upper(admission_number)=ANY($2)`,[ids[0],codes]);
  const phones = staff ? (await client.query(`SELECT m FROM unnest($2::text[]) m
    WHERE EXISTS(SELECT FROM staff st JOIN staff_contacts sc ON sc.staff_id=st.id
      WHERE st.institution_id=$1 AND (sc.mobile_primary=m OR sc.mobile_lookup=contact_index(m)))`,
    [ids[0],rows.map(r=>r.values[3])])).rows.map((r:{m:string})=>r.m) : [];
  const sections = staff ? [] : classOffering ? (await client.query(`SELECT y.id AS year,k.course_name AS name,k.id AS course,
      o.id AS offering,NULL::uuid AS section,'' AS label
    FROM campus_course_offerings o JOIN institution_courses k ON k.id=o.course_id AND k.institution_id=$1 AND k.is_active
    JOIN institution_academic_years y ON y.id=o.academic_year_id AND y.institution_id=$1 AND y.is_current AND y.is_active
    WHERE o.institution_id=$1 AND o.campus_id=$2 AND o.is_active AND o.is_enabled AND o.id=$3
    FOR SHARE OF o,k,y`,[...ids,classOffering])).rows :
    (await client.query(`SELECT y.id AS year,k.course_name AS name,k.id AS course,
      o.id AS offering,c.id AS section,coalesce(c.section_name,'') AS label
    FROM campus_course_offerings o JOIN institution_courses k ON k.id=o.course_id AND k.institution_id=$1 AND k.is_active
    JOIN institution_academic_years y ON y.id=o.academic_year_id AND y.institution_id=$1 AND y.is_current AND y.is_active
    LEFT JOIN campus_course_sections c ON c.campus_course_offering_id=o.id AND c.campus_id=$2 AND c.course_id=k.id AND c.is_active
    WHERE o.institution_id=$1 AND o.campus_id=$2 AND o.is_active AND o.is_enabled ORDER BY name,label`+(lock?' FOR SHARE OF o,k,y':''),ids)).rows;
  const rolls = staff ? [] : classOffering ? (await client.query(`SELECT o.id AS section,upper(d.roll_number) AS roll
    FROM student_academic_details d JOIN campus_course_offerings o ON o.institution_id=$1 AND o.campus_id=$2 AND o.id=$3
      AND o.academic_year_id=d.academic_year_id AND o.course_id=d.course_id
    WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.is_active AND d.is_current AND upper(d.roll_number)=upper($4)`,
    [...ids,classOffering,rows[0].values[5]])).rows :
    (await client.query(`SELECT coalesce(d.campus_course_section_id,o.id) AS section,upper(d.roll_number) AS roll
    FROM student_academic_details d JOIN campus_course_offerings o ON o.institution_id=$1 AND o.campus_id=$2
      AND o.academic_year_id=d.academic_year_id AND o.course_id=d.course_id
    WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.is_active AND d.is_current
    AND upper(roll_number)=ANY($3)`,[...ids,rows.map(r=>r.values[5].toUpperCase())])).rows;
  return {restricted:false as const,policies:policies as Array<{field_key:string;required:boolean;allowed:boolean}>,school:valid.rows[0].school,campus:valid.rows[0].name,sections:sections as Array<{name:string;label:string;section:string|null;offering:string;course:string;year:string}>,phones,
    codes:taken.rows.flatMap((r:{code:string;uid?:string})=>[r.code,r.uid]),rolls:rolls.map((r:{section:string;roll:string})=>r.section+':'+r.roll)};
}

export async function activationSettings(c:Client,s:Scope){
  return (await c.query(`SELECT i.import_activation AS method,i.name AS school,cp.name AS campus,
    ARRAY(SELECT role_code FROM roles WHERE is_active AND role_code IN
      ('TEACHER','LIBRARIAN','FRONT_DESK','SECURITY','DRIVER','ATTENDANT') ORDER BY role_code) AS roles
    FROM institutions i JOIN campuses cp ON cp.institution_id=i.id WHERE i.id=$1 AND cp.id=$2
    AND i.is_active AND cp.is_active`,[s.institutionId,s.campusId])).rows[0] as {method:string;school:string;campus:string;roles:string[]};
}

export async function recordInvites(c:Client,s:Scope,id:string,method:string,count:number){
  await c.query(`UPDATE people_import_jobs SET activation_method=$5,invitation_count=$6
    WHERE institution_id=$1 AND campus_id=$2 AND actor_profile_id=$3 AND id=$4`,
    [s.institutionId,s.campusId,s.profileId,id,method,count]);
}

export async function previewJob(client:Client,s:Scope,hash:string,count:number) {
  return (await client.query(`INSERT INTO people_import_jobs(institution_id,campus_id,kind,actor_profile_id,fingerprint,row_count)
    VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,[...keys(s),s.profileId,hash,count])).rows[0].id;
}

export async function findJob(client:Client,s:Scope,id:string) {
  return (await client.query(`SELECT fingerprint,completed_at,row_count,updated_count,skipped_count,conflict_count FROM people_import_jobs
    WHERE institution_id=$1 AND campus_id=$2 AND kind=$3 AND actor_profile_id=$4 AND id=$5
    AND (completed_at IS NOT NULL OR created_at>now()-interval '15 minutes') FOR UPDATE`,
    [...keys(s),s.profileId,id])).rows[0];
}

export async function recent(s:Scope) {
  return (await db.query(`SELECT id,row_count AS count,completed_at AS imported,invitation_count AS invited,
    updated_count AS updated,skipped_count AS skipped,conflict_count AS conflicts FROM people_import_jobs
    WHERE institution_id=$1 AND campus_id=$2 AND kind=$3 AND completed_at IS NOT NULL
    ORDER BY completed_at DESC LIMIT 5`,keys(s))).rows;
}

export async function saveRows(client:Client,s:Scope,rows:Row[],secret:string,id:string,
  edits:import('./import-reconciliation.js').Edit[]=[],skipped=0,conflicts=0) {
  const data = [s.institutionId,s.campusId,s.accountId,JSON.stringify(rows),secret];
  if (s.kind==='staff') {
    await client.query(`WITH input AS (
      SELECT value->'values' AS v,value->>'role' AS role,value->'registration' AS reg,value#>'{registration,answers}' AS a FROM jsonb_array_elements($4::jsonb)
    ), created AS (
      INSERT INTO staff(institution_id,primary_campus_id,staff_unique_id,employee_code,first_name,last_name,full_name,created_by,updated_by,date_of_birth,gender)
      SELECT $1,$2,upper(v->>0),upper(v->>0),v->>1,nullif(v->>2,''),trim((v->>1)||' '||(v->>2)),$3,$3,
        (a->>'employee.dateOfBirth')::date,a->>'employee.gender'
      FROM input RETURNING id,employee_code
    ), linked AS (
      SELECT id,v,role,reg,a FROM created JOIN input ON employee_code=upper(v->>0)
    ), registration AS (
      INSERT INTO employee_registration_answers(institution_id,campus_id,staff_id,revision,answers_cipher)
      SELECT $1,$2,id,(reg->>'revision')::int,pgp_sym_encrypt(reg::text,$5,'cipher-algo=aes256') FROM linked WHERE reg IS NOT NULL
    ), contacts AS (
      INSERT INTO staff_contacts(staff_id,mobile_primary,imported_mobile,mobile_lookup,updated_by,email_official,
        current_address_line1,current_city,emergency_contact_name,emergency_contact_phone)
      SELECT id,'******'||right(v->>3,4),pgp_sym_encrypt(v->>3,$5),contact_index(v->>3),$3,a->>'employee.email',
        a->>'employee.addressLine1',a->>'employee.city',a->>'employee.emergencyContactName',a->>'employee.emergencyContactMobile' FROM linked
    ), work AS (
      INSERT INTO staff_employment(staff_id,staff_category,employment_type,employment_status,role_code,updated_by,joining_date)
      SELECT id,upper(v->>4),upper(v->>5),'ACTIVE',CASE WHEN upper(v->>4)='TEACHING' THEN 'TEACHER' ELSE role END,$3,(a->>'employee.joiningDate')::date FROM linked
    ) INSERT INTO staff_campus_assignments(staff_id,campus_id,is_primary,is_active,updated_by)
      SELECT id,$2,true,true,$3 FROM linked`,data);
  } else {
    await client.query(`WITH input AS (
      SELECT value AS r,value->'values' AS v FROM jsonb_array_elements($4::jsonb)
    ), created AS (
      INSERT INTO students(institution_id,campus_id,student_unique_id,admission_number,first_name,last_name,full_name,created_by,updated_by,
        import_mobile_cipher,import_mobile_lookup,import_mobile_mask,middle_name,date_of_birth,gender)
      SELECT $1,$2,'STU-'||gen_random_uuid()::text,upper(v->>0),v->>1,nullif(v->>2,''),
        concat_ws(' ',v->>1,r#>>'{registration,answers,identity.middleName}',nullif(v->>2,'')),$3,$3,
        pgp_sym_encrypt(r->>'studentPhone',$5),contact_index(r->>'studentPhone'),'******'||right(r->>'studentPhone',4),
        r#>>'{registration,answers,identity.middleName}',(r#>>'{registration,answers,identity.dateOfBirth}')::date,
        r#>>'{registration,answers,identity.gender}'
      FROM input RETURNING id,admission_number
    ), linked AS (
      SELECT id,r,v FROM created JOIN input ON admission_number=upper(v->>0)
    ), registration AS (
      INSERT INTO student_registration_answers(institution_id,campus_id,student_id,revision,answers_cipher)
      SELECT $1,$2,id,(r#>>'{registration,revision}')::int,pgp_sym_encrypt((r->'registration')::text,$5,'cipher-algo=aes256')
      FROM linked WHERE r ? 'registration'
    ), enrollment AS (
      INSERT INTO student_academic_details(student_id,institution_id,campus_id,academic_year_id,course_id,
        campus_course_offering_id,campus_course_section_id,roll_number,is_current,is_active,created_by,updated_by,board_id,previous_school_name)
      SELECT id,$1,$2,(r->>'year')::uuid,(r->>'course')::uuid,(r->>'offering')::uuid,(r->>'section')::uuid,
        upper(v->>5),true,true,$3,$3,(r->>'board')::uuid,r#>>'{registration,answers,academic.previousSchoolName}' FROM linked
    ) INSERT INTO student_parents(student_id,parent_type,first_name,full_name,mobile_number,imported_mobile,mobile_lookup,created_by,updated_by)
      SELECT id,relation,parent,parent,'******'||right(phone,4),pgp_sym_encrypt(phone,$5),contact_index(phone),$3,$3
      FROM linked CROSS JOIN LATERAL (VALUES ('FATHER',v->>6,v->>7),('MOTHER',v->>8,v->>9)) p(relation,parent,phone)
      WHERE parent<>''`,data);
  }
  await client.query(`UPDATE people_import_jobs SET completed_at=now(),row_count=$4,updated_count=$5,skipped_count=$6,conflict_count=$7
    WHERE id=$1 AND institution_id=$2 AND campus_id=$3`,
    [id,s.institutionId,s.campusId,rows.length+edits.length,edits.length,skipped,conflicts]);
  await client.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,'PEOPLE_IMPORTED','SUCCESS',$4,$5,now())`,[s.institutionId,s.accountId,s.profileId,s.kind.toUpperCase(),
    JSON.stringify({id,campusId:s.campusId,count:rows.length,skipped,conflicts,updates:edits.map(({id,fields})=>({id,fields}))})]);
}
