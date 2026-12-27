import type {Client,Row,Scope} from './people-import.js';
import {SetupConflict} from './onboarding.js';

export type Match={
  line:number;id:string;first:string;last:string;revision:string;detail:string;
  mobile:boolean;category:string;role:string;guardians:boolean;placement:boolean;
  answers:Record<string,string>|null;dob:string|null;gender:string|null;middle:string|null;previous:string|null;
};

export async function existing(c:Client,s:Scope,rows:Row[],lock:boolean,secret:string){
  const staff=s.kind==='staff';
  const input=`WITH input AS (SELECT (value->>'line')::int AS line,value->'values' AS v,value AS r
    FROM jsonb_array_elements($3::jsonb)) `;
  const result=staff?await c.query(input+`
    SELECT i.line,p.id,p.first_name AS first,coalesce(p.last_name,'') AS last,
      concat_ws('/',p.updated_at,e.updated_at,sc.updated_at) AS revision,
      e.employment_type AS detail,e.staff_category AS category,coalesce(e.role_code,'') AS role,
      coalesce(pgp_sym_decrypt(a.answers_cipher,$4)::jsonb->'answers','{}'::jsonb) ||
        jsonb_build_object('employee.dateOfBirth',p.date_of_birth::text,'employee.gender',p.gender,
        'employee.joiningDate',e.joining_date::text,'employee.email',sc.email_official,
        'employee.addressLine1',sc.current_address_line1,'employee.city',sc.current_city,
        'employee.emergencyContactName',sc.emergency_contact_name,'employee.emergencyContactMobile',sc.emergency_contact_phone) AS answers,
      (sc.mobile_primary=i.v->>3 OR sc.mobile_lookup=contact_index(i.v->>3)) AS mobile
    FROM input i JOIN staff p ON upper(p.employee_code)=upper(i.v->>0)
    JOIN staff_contacts sc ON sc.staff_id=p.id
    JOIN staff_employment e ON e.staff_id=p.id AND e.employment_status='ACTIVE'
    LEFT JOIN employee_registration_answers a ON a.staff_id=p.id AND a.institution_id=$1 AND a.campus_id=$2
    WHERE p.institution_id=$1 AND p.primary_campus_id=$2 AND p.is_active AND NOT p.soft_deleted
    ORDER BY p.id`+(lock?' FOR UPDATE OF p,e,sc':''),[s.institutionId,s.campusId,JSON.stringify(rows),secret]):
    await c.query(input+`
    SELECT i.line,p.id,p.first_name AS first,coalesce(p.last_name,'') AS last,
      concat_ws('/',p.updated_at,d.updated_at,a.updated_at,f.updated_at,m.updated_at) AS revision,
      d.roll_number AS detail,p.middle_name AS middle,p.gender,p.date_of_birth::text AS dob,d.previous_school_name AS previous,
      pgp_sym_decrypt(a.answers_cipher,$4)::jsonb->'answers' AS answers,
      (d.academic_year_id=(i.r->>'year')::uuid AND d.course_id=(i.r->>'course')::uuid
       AND d.board_id IS NOT DISTINCT FROM (i.r->>'board')::uuid
       AND d.campus_course_section_id IS NOT DISTINCT FROM (i.r->>'section')::uuid
       AND (d.campus_course_offering_id IS NULL OR d.campus_course_offering_id=(i.r->>'offering')::uuid)) AS placement,
      (coalesce(p.import_mobile_lookup,contact_index(nullif(p.student_mobile,''))) IS NOT DISTINCT FROM contact_index(i.r->>'studentPhone')) AS mobile,
      (coalesce(f.first_name,'')=i.v->>6 AND coalesce(m.first_name,'')=i.v->>8
       AND coalesce(f.mobile_lookup,contact_index(nullif(f.mobile_number,''))) IS NOT DISTINCT FROM contact_index(nullif(i.v->>7,''))
       AND coalesce(m.mobile_lookup,contact_index(nullif(m.mobile_number,''))) IS NOT DISTINCT FROM contact_index(nullif(i.v->>9,''))) AS guardians
    FROM input i JOIN students p ON upper(p.admission_number)=upper(i.v->>0)
    JOIN student_academic_details d ON d.student_id=p.id AND d.institution_id=$1 AND d.campus_id=$2 AND d.is_current AND d.is_active
    LEFT JOIN student_registration_answers a ON a.student_id=p.id AND a.institution_id=$1 AND a.campus_id=$2
    LEFT JOIN student_parents f ON f.student_id=p.id AND f.parent_type='FATHER'
    LEFT JOIN student_parents m ON m.student_id=p.id AND m.parent_type='MOTHER'
    WHERE p.institution_id=$1 AND p.campus_id=$2 AND p.is_active AND NOT p.soft_deleted
    ORDER BY p.id`+(lock?' FOR UPDATE OF p,d':''),[s.institutionId,s.campusId,JSON.stringify(rows),secret]);
  const matches=new Map<number,Match|null>();
  for(const row of result.rows as Match[])matches.set(row.line,matches.has(row.line)?null:row);
  return matches;
}

export type Edit={id:string;line:number;first:string;last:string;detail:string;fields:string[]};
export async function updatePeople(c:Client,s:Scope,edits:Edit[]){
  if(!edits.length)return;
  const staff=s.kind==='staff';
  const result=await c.query(`WITH changes AS (
    SELECT * FROM jsonb_to_recordset($4) AS x(id uuid,first text,last text,detail text)
  ), changed AS (
    UPDATE ${staff?'staff':'students'} p SET first_name=x.first,last_name=nullif(x.last,''),
      full_name=concat_ws(' ',x.first,nullif(p.middle_name,''),nullif(x.last,'')),updated_at=now(),updated_by=$3
    FROM changes x WHERE p.id=x.id AND p.institution_id=$1 AND p.${staff?'primary_campus_id':'campus_id'}=$2
      AND p.is_active AND NOT p.soft_deleted RETURNING p.id,x.detail
  ) `+(staff?`UPDATE staff_employment e SET employment_type=x.detail,updated_at=now(),updated_by=$3
    FROM changed x WHERE e.staff_id=x.id AND e.employment_status='ACTIVE'`:
    `UPDATE student_academic_details d SET roll_number=x.detail,updated_at=now(),updated_by=$3
    FROM changed x WHERE d.student_id=x.id AND d.institution_id=$1 AND d.campus_id=$2 AND d.is_active AND d.is_current`),
    [s.institutionId,s.campusId,s.accountId,JSON.stringify(edits)]);
  if(result.rowCount!==edits.length)throw new SetupConflict('Records changed. Preview again.');
}
