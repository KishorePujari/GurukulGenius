import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';
import type {Entry} from '../services/portfolio.js';

type Class=Scope & {section:string;subject:string};
const keys=(s:Class,student:string)=>[s.institutionId,s.campusId,s.yearId,s.section,student];

export async function roster(c:Client,s:Class,student?:string){
  return (await c.query(`SELECT st.id,st.full_name AS name,st.admission_number AS code FROM students st
    WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.is_active AND NOT st.soft_deleted
      AND ($5::uuid IS NULL OR st.id=$5)
      AND EXISTS(SELECT FROM student_academic_details d WHERE d.student_id=st.id AND d.institution_id=$1
        AND d.campus_id=$2 AND d.academic_year_id=$3 AND d.campus_course_section_id=$4 AND d.is_active AND d.is_current)
    ORDER BY st.full_name,st.id`,[s.institutionId,s.campusId,s.yearId,s.section,student])).rows;
}

export async function create(c:Client,s:Class,student:string,author:string,p:Entry,key:string){
  const {category,occurred,...details}=p;
  return (await c.query(`INSERT INTO lms_portfolio_entries
    (institution_id,campus_id,year_id,section,student,subject,author,category,occurred,details)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,pgp_sym_encrypt($10,$11)) RETURNING id`,
    [...keys(s,student),s.subject,author,category,occurred,JSON.stringify(details),key])).rows[0].id;
}

export async function transition(c:Client,s:Class,student:string,id:string,author:string,publish:boolean){
  return (await c.query(`UPDATE lms_portfolio_entries SET state=$9
    WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3 AND section=$4 AND student=$5
      AND subject=$6 AND id=$7 AND author=$8 AND source_event IS NULL AND (state='Draft' OR (state='Published' AND $9='Archived'))`,
    [...keys(s,student),s.subject,id,author,publish?'Published':'Archived'])).rowCount;
}

export async function entries(c:Client,s:Class,student:string,subjects:string[],author:string|null,key:string){
  return (await c.query(`SELECT id,subject,category,occurred::text,state,author=$7 AND source_event IS NULL AS own,
      pgp_sym_decrypt(details,$8)::jsonb AS details
    FROM lms_portfolio_entries WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3 AND section=$4
      AND student=$5 AND subject=ANY($6::uuid[]) AND state<>'Archived'
      AND (state='Published' OR author=$7) ORDER BY occurred DESC,created_at DESC`,
    [...keys(s,student),subjects,author,key])).rows;
}

export async function development(c:Client,s:Class,student:string,subjects:string[]){
  return (await c.query(`SELECT i.subject,count(*)::int AS assigned,count(r.item)::int AS completed,
    sum(r.score) FILTER(WHERE i.kind='Assessment')::int AS score,
    sum(r.total) FILTER(WHERE i.kind='Assessment')::int AS total,
    count(r.item) FILTER(WHERE i.kind='Reading')::int AS readings,
    coalesce(sum((p.progress->>'mastered')::int),0)::int AS mastered,
    coalesce(jsonb_agg(jsonb_build_object('topic',i.topic,'title',i.title,'ratings',l.ratings) ORDER BY i.topic,i.title)
      FILTER(WHERE l.ratings IS NOT NULL),'[]') AS skills
    FROM lms_items i LEFT JOIN LATERAL (
      SELECT item,score,total FROM lms_results WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3
        AND section=$4 AND student=$5 AND subject=i.subject AND item=i.id ORDER BY attempt DESC LIMIT 1
    ) r ON true
    LEFT JOIN lms_skill_responses l ON l.institution_id=$1 AND l.campus_id=$2 AND l.year_id=$3
      AND l.section=$4 AND l.student=$5 AND l.subject=i.subject AND l.item=i.id
    LEFT JOIN lms_reading_progress p ON p.institution_id=$1 AND p.campus_id=$2 AND p.year_id=$3
      AND p.section=$4 AND p.student=$5 AND p.subject=i.subject AND p.item=i.id
    WHERE i.institution_id=$1 AND i.campus_id=$2 AND i.year_id=$3 AND i.section=$4
      AND i.subject=ANY($6::uuid[]) AND i.state='Published' GROUP BY i.subject`,
    [...keys(s,student),subjects])).rows;
}
