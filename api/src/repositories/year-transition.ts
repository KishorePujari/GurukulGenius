import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';
import type {Decision} from '../services/year-transition.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId];
export async function roster(c:Client,s:Scope,section:string,page:number,ids?:string[]){
  return (await c.query(`SELECT st.id,st.full_name AS name,st.admission_number AS admission,
    d.roll_number AS roll,d.id AS enrollment,d.academic_year_id AS year,d.course_id AS course,
    st.updated_at::text||'/'||d.updated_at::text AS revision
    FROM student_academic_details d JOIN students st ON st.id=d.student_id AND st.institution_id=$1
      AND st.campus_id=$2 AND st.is_active AND NOT st.soft_deleted
    WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.campus_course_section_id=$3 AND d.is_active AND d.is_current
      AND ($4::uuid[] IS NULL OR st.id=ANY($4))
    ORDER BY d.roll_number,st.id LIMIT 201 OFFSET $5 ${ids?'FOR UPDATE OF st,d':''}`,
    [...keys(s),section,ids??null,(page-1)*200])).rows as Array<{id:string;name:string;admission:string;
      roll:string|null;year:string;course:string;revision:string}>;
}

export async function conflicts(c:Client,s:Scope,ids:string[],year:string|null,sections:string[]){
  const rows=await c.query(`SELECT st.id,
    EXISTS(SELECT FROM student_academic_details WHERE institution_id=$1 AND student_id=st.id AND academic_year_id=$4) duplicate,
    EXISTS(SELECT FROM fee_balances WHERE institution_id=$1 AND campus_id=$2 AND student_id=st.id AND balance>0) unpaid,
    EXISTS(SELECT FROM library_loans WHERE institution_id=$1 AND campus_id=$2 AND borrower=st.id AND kind='Student'
      AND (state='Issued' OR (fine>0 AND settlement IS NULL))) library,
    EXISTS(SELECT FROM transport_riders WHERE institution_id=$1 AND campus_id=$2 AND student_id=st.id) transport
    FROM students st WHERE institution_id=$1 AND campus_id=$2 AND id=ANY($3::uuid[])`,[...keys(s),ids,year]);
  const rolls=await c.query(`SELECT campus_course_section_id AS section,upper(roll_number) AS roll
    FROM student_academic_details WHERE institution_id=$1 AND campus_id=$2 AND is_active AND is_current
    AND campus_course_section_id=ANY($3::uuid[])`,[...keys(s),sections]);
  type Flags={id:string;duplicate:boolean;unpaid:boolean;library:boolean;transport:boolean};
  return {flags:new Map((rows.rows as Flags[]).map(r=>[r.id,r])),
    taken:new Set((rolls.rows as {section:string;roll:string}[]).map(r=>r.section+':'+r.roll))};
}

export async function save(c:Client,s:Scope,actor:string,source:string,label:string,year:string|null,
  term:string|null,decisions:Decision[],reason:string){
  await c.query(`DELETE FROM student_year_batches WHERE institution_id=$1 AND campus_id=$2
    AND committed_at IS NULL AND created_at<now()-interval '30 minutes'`,keys(s));
  return (await c.query(`INSERT INTO student_year_batches(institution_id,campus_id,actor_id,source_section,source_label,
    target_year,target_label,decisions,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [...keys(s),actor,source,label,year,term,JSON.stringify(decisions),reason])).rows[0].id as string;
}
export async function batch(c:Client,s:Scope,actor:string,id:string){
  return (await c.query(`SELECT source_section AS source,target_year AS year,decisions,reason,committed_at,
    created_at<clock_timestamp()-interval '30 minutes' AS expired FROM student_year_batches
    WHERE institution_id=$1 AND campus_id=$2 AND actor_id=$3 AND id=$4 FOR UPDATE`,[...keys(s),actor,id])).rows[0];
}
export async function finish(c:Client,s:Scope,id:string){
  await c.query('UPDATE student_year_batches SET committed_at=now() WHERE institution_id=$1 AND campus_id=$2 AND id=$3',
    [...keys(s),id]);
}
export async function history(c:Client,s:Scope,page:number){
  return (await c.query(`SELECT id,source_label AS source,target_label AS target,reason,committed_at AS date,
    jsonb_array_length(decisions) AS total FROM student_year_batches WHERE institution_id=$1 AND campus_id=$2
    AND committed_at IS NOT NULL ORDER BY committed_at DESC,id LIMIT 26 OFFSET $3`,[...keys(s),(page-1)*25])).rows;
}
