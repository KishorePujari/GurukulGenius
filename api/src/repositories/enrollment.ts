import type {Client} from './people-import.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';
import {SetupConflict} from './onboarding.js';
import {env} from '../config.js';

export type Scope={institutionId:string;campusId:string};
const keys=(s:Scope)=>[s.institutionId,s.campusId];

export async function lock(c:Client,s:Scope) {
  const r=await c.query(`SELECT i.code FROM institutions i JOIN campuses cp ON cp.institution_id=i.id
    WHERE i.id=$1 AND cp.id=$2 AND i.is_active AND cp.is_active
    AND i.launch_state NOT IN ('SUSPENDED','ARCHIVED') FOR UPDATE OF i`,keys(s));
  if (!r.rowCount||r.rows[0].code===env.DEMO_INSTITUTION_CODE) throw new SetupConflict('Campus unavailable or read-only.');
}

// Only pass a saved offering from a portal or request, never a caller-supplied target.
export async function sections(c:Client,s:Scope,includeClasses=false,savedOffering?:string,yearId?:string) {
  return (await c.query(`SELECT coalesce(cs.id,o.id) AS id,cs.id IS NULL AS "classOnly",
    k.course_name AS course,coalesce(cs.section_name,'') AS label,k.id AS "courseId",
    o.id AS offering,y.id AS year,y.display_name AS term,y.is_current AS current,y.start_date::text AS start,
    o.seats_planned AS planned,coalesce(l.seats,cl.seats) AS seats,coalesce(d.n,0)+coalesce(a.n,0) AS used
    FROM campus_course_offerings o JOIN institution_courses k ON k.id=o.course_id AND k.institution_id=$1 AND k.is_active
    LEFT JOIN campus_course_sections cs ON cs.campus_course_offering_id=o.id AND cs.campus_id=$2 AND cs.course_id=k.id AND cs.is_active
      AND $4::uuid IS NULL
    JOIN institution_academic_years y ON y.id=o.academic_year_id AND y.institution_id=$1 AND y.is_active
    LEFT JOIN admission_limits l ON l.institution_id=$1 AND l.campus_id=$2 AND l.section_id=cs.id
    LEFT JOIN admission_class_limits cl ON cs.id IS NULL AND cl.institution_id=$1 AND cl.campus_id=$2 AND cl.offering_id=o.id
    LEFT JOIN (SELECT coalesce(d.campus_course_section_id,d.campus_course_offering_id,co.id) AS id,count(*)::int n
      FROM student_academic_details d LEFT JOIN campus_course_offerings co ON d.campus_course_section_id IS NULL
        AND d.campus_course_offering_id IS NULL AND co.institution_id=$1 AND co.campus_id=$2
        AND co.academic_year_id=d.academic_year_id AND co.course_id=d.course_id
      WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.is_current AND d.is_active GROUP BY 1) d ON d.id=coalesce(cs.id,o.id)
    LEFT JOIN (SELECT coalesce(section_id,offering_id) AS id,count(*)::int n FROM admission_requests
      WHERE institution_id=$1 AND campus_id=$2 AND status IN ('Reserved','Verified') GROUP BY 1) a ON a.id=coalesce(cs.id,o.id)
    WHERE o.institution_id=$1 AND o.campus_id=$2 AND o.is_active AND o.is_enabled AND ($3 OR cs.id IS NOT NULL)
      AND ($4::uuid IS NULL OR o.id=$4) AND ($5::uuid IS NULL OR o.academic_year_id=$5)
    ORDER BY y.start_date,k.course_name,cs.section_name`,[...keys(s),includeClasses,savedOffering,yearId])).rows as Array<{
    classOnly?:boolean;
    id:string;course:string;label:string;courseId:string;offering:string;year:string;term:string;start:string;
    current:boolean;seats:number|null;used:number;planned?:number|null}>;
}
export type Section=Awaited<ReturnType<typeof sections>>[number];

export async function capacity(c:Client,s:Scope,section:string,seats:number,classOnly=false) {
  if(classOnly){
    await c.query(`INSERT INTO admission_class_limits(institution_id,campus_id,offering_id,seats) VALUES($1,$2,$3,$4)
      ON CONFLICT(institution_id,campus_id,offering_id) DO UPDATE SET seats=$4`,[...keys(s),section,seats]);
    return;
  }
  await c.query(`INSERT INTO admission_limits(institution_id,campus_id,section_id,seats) VALUES($1,$2,$3,$4)
    ON CONFLICT(institution_id,campus_id,section_id) DO UPDATE SET seats=$4`,[...keys(s),section,seats]);
}
export async function list(c:Client,s:Scope,life:boolean,owner:string|null,q:string,page:number,stage?:string) {
  const args=[...keys(s),q,(page-1)*25];
  if (!life) return (await c.query(`SELECT id,applicant AS name,masked,source,status,coalesce(section_id,offering_id) AS section,version,
    CASE WHEN $5::uuid IS NULL THEN documents END AS documents,
    CASE WHEN $5::uuid IS NULL AND status IN ('Reserved','Verified') THEN pgp_sym_decrypt(contact,$6)::jsonb->>'parent' END AS parent,
    assessment,checks,decision_reason AS reason,created_at AS created,
    (SELECT json_build_object('amount',amount,'paid',paid_at,'expires',expires,'accepted',accepted,'plan',plan,'invoice',invoice)
      FROM admission_intakes WHERE institution_id=$1 AND campus_id=$2 AND request_id=ar.id) AS intake,
    (SELECT st.admission_number FROM students st WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.id=ar.student_id) AS admission,
    fee_plan AS plan,student_id AS student FROM admission_requests ar WHERE institution_id=$1 AND campus_id=$2
    AND ($7::text IS NULL OR status=$7)
    AND strpos(lower(applicant),lower($3))>0 AND ($5::uuid IS NULL OR created_by=$5)
    ORDER BY created_at DESC,id LIMIT 26 OFFSET $4`,[...args,owner,env.STUDENT_PII_SECRET,stage])).rows;
  return (await c.query(`SELECT st.id,st.full_name AS name,st.admission_number AS admission,
    d.campus_course_section_id AS section,st.updated_at::text AS revision,
    coalesce(ex.kind,CASE WHEN st.is_active THEN 'Active' ELSE 'Inactive' END) AS status
    FROM students st LEFT JOIN student_academic_details d ON d.student_id=st.id AND d.institution_id=$1
      AND d.campus_id=$2 AND d.is_active AND d.is_current
    LEFT JOIN LATERAL (SELECT kind FROM student_events WHERE institution_id=$1 AND campus_id=$2 AND student_id=st.id
      AND kind IN ('Withdrawn','Alumni') ORDER BY created_at DESC LIMIT 1) ex ON NOT st.is_active
    WHERE st.institution_id=$1 AND st.campus_id=$2 AND NOT st.soft_deleted
    AND strpos(lower(st.full_name||' '||coalesce(st.admission_number,'')),lower($3))>0
    ORDER BY st.full_name,st.id LIMIT 26 OFFSET $4`,args)).rows;
}
export type Contact={first:string;last:string;parent:string;relation:'Mother'|'Father';mobile:string};
export async function enquire(c:Client,s:Scope,section:string,actor:TenantAccessProfile|null,data:Contact,source='Walk-in',classOnly=false) {
  const result=await c.query(`INSERT INTO admission_requests(institution_id,campus_id,${classOnly?'offering_id':'section_id'},applicant,contact,phone_key,masked,source,created_by)
    VALUES($1,$2,$3,$4,pgp_sym_encrypt($5,$6),contact_index($7),'******'||right($7,4),$8,$9)
    ON CONFLICT DO NOTHING RETURNING id`,[...keys(s),section,(data.first+' '+data.last).trim(),JSON.stringify(data),
    env.STUDENT_PII_SECRET,data.mobile,!actor||actor.roleCode==='PARENT'?'Online':source,actor?.accountId]);
  if (!result.rowCount) throw new SetupConflict('This application already exists.');
  return result.rows[0].id as string;
}
export async function request(c:Client,s:Scope,id:string,approve:boolean) {
  return (await c.query(`SELECT status,version,coalesce(section_id,offering_id) AS section,offering_id AS offering,created_by AS owner,assessment,
    CASE WHEN $4 THEN pgp_sym_decrypt(application_cipher,$5)::jsonb END AS form,
    CASE WHEN $4 THEN pgp_sym_decrypt(contact,$5)::jsonb END AS data
    FROM admission_requests WHERE institution_id=$1 AND campus_id=$2 AND id=$3 FOR UPDATE`,
    [...keys(s),id,approve,env.STUDENT_PII_SECRET])).rows[0];
}
export async function review(c:Client,s:Scope,id:string,status:string,fields:{
  form?:object;assessment?:object;checks?:object;reason?:string
}){
  await c.query(`UPDATE admission_requests SET status=$4,version=version+1,
    application_cipher=coalesce(pgp_sym_encrypt($5,$6),application_cipher),
    assessment=coalesce($7,assessment),checks=coalesce($8,checks),decision_reason=coalesce($9,decision_reason)
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[...keys(s),id,status,fields.form?JSON.stringify(fields.form):null,
    env.STUDENT_PII_SECRET,fields.assessment,fields.checks,fields.reason]);
}
export async function completeProfile(c:Client,s:Scope,id:string,form:{dob:string;gender:string;previous:string;registration?:{answers:Record<string,string>}},board:string|null=null){
  await c.query(`UPDATE students SET date_of_birth=$4,gender=$5,middle_name=$6,
      full_name=concat_ws(' ',first_name,$6::text,nullif(last_name,'')) WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,
    [...keys(s),id,form.dob,form.gender,form.registration?.answers['identity.middleName']||null]);
  await c.query(`UPDATE student_academic_details SET previous_school_name=nullif($4,''),board_id=coalesce($5,board_id),
    admission_date=(now() AT TIME ZONE 'Asia/Kolkata')::date,admission_type=CASE WHEN $4='' THEN 'NEW' ELSE 'TRANSFER' END
    WHERE institution_id=$1 AND campus_id=$2 AND student_id=$3 AND is_current AND is_active`,[...keys(s),id,form.previous,board]);
}
export async function verify(c:Client,s:Scope,id:string,documents:string,checks:object){
  await c.query(`UPDATE admission_requests SET status='Verified',version=version+1,documents=$4,checks=$5
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[...keys(s),id,documents,checks]);
}
export async function update(c:Client,s:Scope,id:string,status:string,docs?:string,student?:string,plan?:string) {
  await c.query(`UPDATE admission_requests SET status=$4,version=version+1,documents=coalesce($5,documents),student_id=$6,fee_plan=$7
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[...keys(s),id,status,docs,student,plan]);
}
export async function alreadyEnrolled(c:Client,s:Scope,id:string,year:string,dob?:string){
  const result=await c.query(`SELECT 1 FROM admission_requests ar
    JOIN students st ON st.institution_id=$1 AND NOT st.soft_deleted
      AND lower(regexp_replace(trim(st.full_name),'[[:space:]]+',' ','g'))=
          lower(regexp_replace(trim(ar.applicant),'[[:space:]]+',' ','g'))
    JOIN student_academic_details d ON d.institution_id=$1 AND d.student_id=st.id AND d.academic_year_id=$4
      AND d.is_active AND d.is_current
    JOIN student_parents sp ON sp.student_id=st.id
    WHERE ar.institution_id=$1 AND ar.campus_id=$2 AND ar.id=$3
      AND (sp.mobile_lookup=ar.phone_key OR contact_index(sp.mobile_number)=ar.phone_key)
      AND ($5::date IS NULL OR st.date_of_birth IS NULL OR st.date_of_birth=$5) LIMIT 1`,
    [...keys(s),id,year,dob]);
  return !!result.rowCount;
}
export async function admitted(c:Client,s:Scope,number:string) {
  return (await c.query('SELECT id FROM students WHERE institution_id=$1 AND campus_id=$2 AND admission_number=$3',
    [...keys(s),number])).rows[0].id as string;
}
export async function student(c:Client,s:Scope,id:string) {
  return (await c.query(`SELECT st.full_name AS name,st.admission_number AS admission,st.is_active AS active,
    st.updated_at::text AS revision,d.id AS enrollment,d.academic_year_id AS year,y.start_date::text AS start,
    d.campus_course_section_id AS section,d.campus_course_offering_id AS offering,k.id AS "courseId",k.course_name AS course,cs.section_name AS label,y.display_name AS term,
    d.roll_number AS roll,d.board_id AS "boardId",y.end_date::text AS expiry,
    i.name AS school,cp.name AS campus FROM students st JOIN institutions i ON i.id=st.institution_id
    JOIN campuses cp ON cp.id=st.campus_id AND cp.institution_id=i.id
    LEFT JOIN student_academic_details d ON d.institution_id=i.id AND d.campus_id=cp.id AND d.student_id=st.id AND d.is_current AND d.is_active
    LEFT JOIN institution_academic_years y ON y.id=d.academic_year_id AND y.institution_id=i.id
    LEFT JOIN institution_courses k ON k.id=d.course_id AND k.institution_id=i.id
    LEFT JOIN campus_course_sections cs ON cs.id=d.campus_course_section_id AND cs.campus_id=cp.id
    WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.id=$3 AND NOT st.soft_deleted FOR UPDATE OF st`,
    [...keys(s),id])).rows[0];
}
export async function history(c:Client,s:Scope,id:string) {
  return (await c.query(`SELECT id,kind,details,created_at AS date,document_no AS serial,revoked_at AS revoked FROM student_events
    WHERE institution_id=$1 AND campus_id=$2 AND student_id=$3 ORDER BY created_at DESC`,[...keys(s),id])).rows;
}
export async function event(c:Client,s:Scope,id:string,actor:TenantAccessProfile,kind:string,details:object) {
  await c.query(`INSERT INTO student_events(institution_id,campus_id,student_id,actor_id,kind,details)
    VALUES($1,$2,$3,$4,$5,$6)`,[...keys(s),id,actor.profileId,kind,JSON.stringify(details)]);
}
export async function audit(c:Client,s:Scope,a:TenantAccessProfile,kind:string,id:string) {
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','STUDENTS',$5,now())`,[s.institutionId,a.accountId,a.profileId,
    'ENROLLMENT_'+kind.toUpperCase(),JSON.stringify({id,campusId:s.campusId})]);
}
export async function checkRoll(c:Client,s:Scope,id:string|null,t:Section,roll?:string){
  if(!roll)return;
  const conflict=await c.query(`SELECT FROM student_academic_details WHERE institution_id=$1 AND campus_id=$2
    AND academic_year_id=$3 AND student_id IS DISTINCT FROM $4::uuid AND is_active AND is_current
    AND (campus_course_section_id=$5 OR ($6 AND campus_course_section_id IS NULL AND course_id=$7))
    AND upper(btrim(roll_number))=upper(btrim($8)) LIMIT 1`,
    [...keys(s),t.year,id,t.id,!!t.classOnly,t.courseId,roll]);
  if(conflict.rowCount)throw new SetupConflict('That roll number is in use.');
}

export async function checkAdmissionNumber(c:Client,s:Scope,id:string,number:string){
  if(!number)return;
  const conflict=await c.query(`SELECT FROM students WHERE institution_id=$1 AND id IS DISTINCT FROM $2::uuid
    AND upper(btrim(admission_number))=upper(btrim($3)) LIMIT 1`,[s.institutionId,id||null,number]);
  if(conflict.rowCount)throw new SetupConflict('That admission number is already in use.');
}

export async function place(c:Client,s:Scope,id:string,actor:TenantAccessProfile,sameYear:boolean,dest?:string,t?:Section,roll?:string) {
  const args=[...keys(s),id,actor.accountId];
  if (!t || dest!==s.campusId) {
    const unpaid=await c.query(`SELECT FROM fee_balances WHERE institution_id=$1 AND campus_id=$2
      AND student_id=$3 AND balance>0 LIMIT 1`,[...keys(s),id]);
    if (unpaid.rowCount) throw new SetupConflict('Clear outstanding invoices before exit or campus transfer.');
    const library=await c.query(`SELECT FROM library_loans WHERE institution_id=$1 AND campus_id=$2
      AND borrower=$3 AND kind='Student' AND (state='Issued' OR (fine>0 AND settlement IS NULL)) LIMIT 1`,args.slice(0,3));
    if (library.rowCount) throw new SetupConflict('Return library books and clear fines before exit or campus transfer.');
    const transport=await c.query(`SELECT FROM transport_riders WHERE institution_id=$1 AND campus_id=$2
      AND student_id=$3 LIMIT 1`,args.slice(0,3));
    if (transport.rowCount) throw new SetupConflict('Remove the student from their transport route first.');
    await c.query(`UPDATE library_loans SET state='Cancelled' WHERE institution_id=$1 AND campus_id=$2
      AND borrower=$3 AND kind='Student' AND state='Waiting'`,args.slice(0,3));
  }
  if(t&&dest)await checkRoll(c,{...s,campusId:dest},id,t,roll);
  if (!sameYear) await c.query(`UPDATE student_academic_details SET is_current=false,updated_at=now(),updated_by=$4
    WHERE institution_id=$1 AND campus_id=$2 AND student_id=$3 AND is_active AND is_current`,args);
  if (t) {
    if (sameYear) await c.query(`UPDATE student_academic_details SET campus_id=$5,course_id=$6,campus_course_offering_id=$7,
      campus_course_section_id=$8,roll_number=$9,updated_by=$4,updated_at=now()
      WHERE institution_id=$1 AND campus_id=$2 AND student_id=$3 AND is_active AND is_current`,
      [...args,dest,t.courseId,t.offering,t.classOnly?null:t.id,roll]);
    else await c.query(`INSERT INTO student_academic_details(institution_id,campus_id,student_id,academic_year_id,course_id,
      campus_course_offering_id,campus_course_section_id,roll_number,created_by,updated_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)`,[s.institutionId,dest,id,t.year,t.courseId,t.offering,t.id,roll,actor.accountId]);
  }
  await c.query(`UPDATE students SET campus_id=coalesce($5,campus_id),is_active=$6,updated_by=$4,updated_at=clock_timestamp()
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[...args,dest,!!t]);
}
