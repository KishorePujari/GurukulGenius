import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';
import type {TenantAccessProfile as Actor} from '../services/tenant-access-service.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId];
const today="(now() AT TIME ZONE 'Asia/Kolkata')::date";
const matching='institution_id=$1 AND campus_id=$2 AND survey_id=$3';
const scoped='f.institution_id=$1 AND f.campus_id=$2';
const assigned=`a.is_active AND (a.valid_from IS NULL OR a.valid_from<=${today})
  AND (a.valid_to IS NULL OR a.valid_to>=${today})`;
const teachersSql=`SELECT DISTINCT st.id,st.full_name AS name FROM staff st
  JOIN staff_employment e ON e.staff_id=st.id AND e.staff_category='TEACHING' AND e.employment_status IN ('ACTIVE','ON_LEAVE')
  JOIN class_section_staff_assignments a ON a.institution_id=$1 AND a.staff_id=st.id AND ${assigned}
  JOIN campus_course_sections cs ON cs.id=a.campus_course_section_id AND cs.campus_id=$2 AND cs.is_active
  WHERE st.institution_id=$1 AND st.is_active AND NOT st.soft_deleted`;
export async function teachers(c:Client,s:Scope){
  return (await c.query(teachersSql+' ORDER BY name,st.id',keys(s))).rows as {id:string;name:string}[];
}
export type Form={title:string;category:string;audience:string;teacher?:string;questions:string[];deadline:string};
export async function create(c:Client,s:Scope,v:Form){
  return (await c.query(`WITH created AS (
    INSERT INTO survey_forms(institution_id,campus_id,title,category,audience,teacher,questions,deadline)
    SELECT $1,$2,$3,$4,$5,$6,$7,$8 WHERE $8::date>=${today} RETURNING id)
    INSERT INTO survey_totals(institution_id,campus_id,survey_id,sums,favorable)
    SELECT $1,$2,id,array_fill(0::bigint,ARRAY[cardinality($7::text[])]),array_fill(0,ARRAY[cardinality($7::text[])])
    FROM created RETURNING survey_id AS id`,[...keys(s),v.title,v.category,v.audience,v.teacher,v.questions,v.deadline])).rows[0]?.id;
}
export async function forms(c:Client,s:Scope,a:Actor,students:string[],id?:string,page=1){
  const audience=['PARENT','STUDENT'].includes(a.roleCode)?a.roleCode:null;
  return (await c.query(`SELECT f.id,f.title,f.category,f.audience,f.questions,f.deadline::text,
      f.closed OR f.deadline<${today} AS closed,t.full_name AS teacher,
      EXISTS(SELECT FROM survey_participation WHERE institution_id=$1 AND campus_id=$2 AND survey_id=f.id AND account_id=$3) AS done
    FROM survey_forms f LEFT JOIN staff t ON t.id=f.teacher AND t.institution_id=$1
    WHERE ${scoped} AND ($4::uuid IS NULL OR f.id=$4)
      AND ($5::text IS NULL OR (f.audience=$5 AND (f.teacher IS NULL OR (
        f.teacher IN (SELECT id FROM (${teachersSql}) active_teachers) AND EXISTS(
          SELECT FROM student_academic_details d JOIN class_section_staff_assignments a
            ON a.institution_id=$1 AND a.campus_course_section_id=d.campus_course_section_id AND ${assigned}
          JOIN campus_course_sections cs ON cs.id=d.campus_course_section_id AND cs.campus_id=$2 AND cs.is_active
          WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.student_id=ANY($6::uuid[])
            AND d.is_current AND d.is_active AND a.staff_id=f.teacher)))))
    ORDER BY (f.closed OR f.deadline<${today}),f.created_at DESC,f.id LIMIT 21 OFFSET $7
    ${id?'FOR SHARE OF f':''}`,[...keys(s),a.accountId,id,audience,students,(page-1)*20])).rows;
}
export async function respond(c:Client,s:Scope,id:string,account:string,ratings:number[],sentiment:string){
  const args=[...keys(s),id];
  const inserted=await c.query(`INSERT INTO survey_participation(institution_id,campus_id,survey_id,account_id)
    VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`,[...args,account]);
  if(!inserted.rowCount)return false;
  // Serialize aggregate changes on this survey only. Never persist per-person ratings or comments.
  await c.query(`UPDATE survey_totals SET responses=responses+1,
    sums=ARRAY(SELECT sums[i]+($4::int[])[i] FROM generate_subscripts(sums,1) i ORDER BY i),
    favorable=ARRAY(SELECT favorable[i]+(($4::int[])[i]>=4)::int FROM generate_subscripts(favorable,1) i ORDER BY i),
    positive=positive+($5='positive')::int,negative=negative+($5='negative')::int,
    mixed=mixed+($5='mixed')::int,unclassified=unclassified+($5='unclassified')::int
    WHERE ${matching}`,[...args,ratings,sentiment]);
  return true;
}
export async function close(c:Client,s:Scope,id:string){
  return (await c.query(`UPDATE survey_forms f SET closed=true WHERE ${scoped} AND id=$3 AND NOT closed
    AND deadline>=${today}`,[...keys(s),id])).rowCount;
}
export async function totals(c:Client,s:Scope,id:string){
  return (await c.query(`SELECT responses,sums,favorable,positive,negative,mixed,unclassified
    FROM survey_totals WHERE ${matching}`,[...keys(s),id])).rows[0];
}
export async function audit(c:Client,s:Scope,a:Actor,id:string,action:string){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,'SURVEY_ADMIN','SUCCESS','SURVEYS',$4,now())`,
    [s.institutionId,a.accountId,a.profileId,JSON.stringify({id,action,campusId:s.campusId})]);
}
