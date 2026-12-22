import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';
import type {TenantAccessProfile as Actor} from '../services/tenant-access-service.js';
import type {Question} from '../services/lms.js';
import {SetupConflict} from './onboarding.js';

export async function writable(c:Client,s:Scope,demo:string){
  const row=await c.query(`SELECT id FROM institutions WHERE id=$1 AND is_active AND code<>$2
    AND launch_state NOT IN ('SUSPENDED','ARCHIVED') FOR SHARE`,[s.institutionId,demo]);
  if(!row.rowCount)throw new SetupConflict('School unavailable or read-only.');
}

type Class=Scope & {section:string;subject:string};
const keys=(s:Class)=>[s.institutionId,s.campusId,s.yearId,s.section,s.subject];
const scope='institution_id=$1 AND campus_id=$2 AND year_id=$3 AND section=$4 AND subject=$5';

export async function enrollment(c:Client,s:Class,student:string,write:boolean){
  return (await c.query(`SELECT st.id FROM students st JOIN student_academic_details d ON d.student_id=st.id
    WHERE st.institution_id=$1 AND st.campus_id=$2 AND d.institution_id=$1 AND d.campus_id=$2
    AND d.academic_year_id=$3 AND d.campus_course_section_id=$4 AND st.id=$5 AND d.is_active AND d.is_current
    AND st.is_active AND NOT st.soft_deleted`+(write?' FOR UPDATE OF st':''),
    [s.institutionId,s.campusId,s.yearId,s.section,student])).rowCount;
}
export async function question(c:Client,s:Class,author:string,p:Question){
  return (await c.query(`INSERT INTO lms_questions(institution_id,campus_id,year_id,section,subject,author,question)
    VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,[...keys(s),author,p])).rows[0].id;
}
export async function bank(c:Client,s:Class,ids?:string[]){
  return (await c.query(`SELECT id,question FROM lms_questions WHERE ${scope} AND ($6::uuid[] IS NULL OR id=ANY($6))
    ORDER BY array_position($6::uuid[],id),created DESC,id`,[...keys(s),ids])).rows as {id:string;question:Question}[];
}
export async function create(c:Client,s:Class,author:string,p:{kind:string;title:string;topic:string;due?:string},body:object){
  return (await c.query(`INSERT INTO lms_items(institution_id,campus_id,year_id,section,subject,author,kind,title,topic,due,body)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
    [...keys(s),author,p.kind,p.title,p.topic,p.due,body])).rows[0].id;
}
export async function item(c:Client,s:Class,id:string,edit:boolean){
  return (await c.query(`SELECT kind,title,topic,state,body,due,due<=clock_timestamp() AS expired FROM lms_items
    WHERE ${scope} AND id=$6 `+(edit?'FOR UPDATE':'FOR SHARE'),[...keys(s),id])).rows[0];
}
export async function state(c:Client,s:Class,id:string,value:string){
  await c.query(`UPDATE lms_items SET state=$7 WHERE ${scope} AND id=$6`,[...keys(s),id,value]);
}
export async function list(c:Client,s:Class,student:string|undefined,content:boolean,quiz:boolean,skills=false){
  return (await c.query(`SELECT i.id,i.title,i.kind,i.topic,i.state,i.due,i.due<=now() AS expired,
      CASE WHEN i.kind='LifeSkill' AND $9 THEN (SELECT count(*)::int FROM lms_skill_responses
        WHERE ${scope} AND item=i.id AND reviewed_at IS NULL) END AS pending,
      CASE WHEN i.kind='LifeSkill' THEN (SELECT ratings FROM lms_skill_responses
        WHERE ${scope} AND item=i.id AND student=$6) END AS ratings,
      ARRAY(SELECT DISTINCT q->>'topic' FROM jsonb_array_elements(i.body->'questions') q) AS topics,
      jsonb_array_length(i.body->'questions') AS count,coalesce(r.attempt,0) AS attempts,r.score,r.total,r.recorded
    FROM lms_items i LEFT JOIN LATERAL (SELECT attempt,score,total,recorded FROM lms_results
      WHERE ${scope} AND student=$6 AND item=i.id ORDER BY attempt DESC LIMIT 1) r ON true
    WHERE i.institution_id=$1 AND i.campus_id=$2 AND i.year_id=$3 AND i.section=$4 AND i.subject=$5
      AND (i.state='Published' OR (i.state='Draft' AND CASE WHEN i.kind='LifeSkill' THEN $9::boolean WHEN i.kind IN ('Practice','Assessment','Adaptive','Diagnostic') THEN $8::boolean ELSE $7::boolean END))
    ORDER BY i.created DESC,i.id`,[...keys(s),student,content,quiz,skills])).rows;
}
export async function reflect(c:Client,s:Class,student:string,id:string,choice:number,text:string,decision:boolean,key:string){
  await c.query(`INSERT INTO lms_skill_responses(institution_id,campus_id,year_id,section,subject,student,item,choice,reflection,decision)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,encode(pgp_sym_encrypt($9,$11),'base64'),$10)`,
    [...keys(s),student,id,choice,text,decision,key]);
}
export async function skillResponse(c:Client,s:Class,student:string,id:string,key:string,privateAccess:boolean){
  return (await c.query(`SELECT choice,decision,ratings,reviewed_at,
    CASE WHEN $9 THEN pgp_sym_decrypt(decode(reflection,'base64'),$8) END AS reflection,
    pgp_sym_decrypt(decode(feedback,'base64'),$8) AS feedback
    FROM lms_skill_responses WHERE ${scope} AND student=$6 AND item=$7`,
    [...keys(s),student,id,key,privateAccess])).rows[0];
}
export async function assess(c:Client,s:Class,student:string,id:string,ratings:number[],feedback:string,actor:string,key:string){
  return (await c.query(`UPDATE lms_skill_responses SET ratings=$8,feedback=encode(pgp_sym_encrypt($9,$11),'base64'),
    reviewer=$10,reviewed_at=clock_timestamp() WHERE ${scope} AND student=$6 AND item=$7 AND reviewed_at IS NULL`,
    [...keys(s),student,id,ratings,feedback,actor,key])).rowCount;
}
export async function pending(c:Client,s:Class,id:string){
  return (await c.query(`SELECT st.id,st.full_name AS name,st.admission_number AS code
    FROM students st WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.is_active AND NOT st.soft_deleted
    AND EXISTS(SELECT FROM student_academic_details d WHERE d.institution_id=$1 AND d.campus_id=$2
      AND d.academic_year_id=$3 AND d.campus_course_section_id=$4 AND d.student_id=st.id AND d.is_active AND d.is_current)
    AND EXISTS(SELECT FROM lms_skill_responses WHERE ${scope} AND item=$6 AND student=st.id AND reviewed_at IS NULL)
    ORDER BY st.full_name,st.id LIMIT 50`,[...keys(s),id])).rows;
}
export async function attempts(c:Client,s:Class,student:string,id:string){
  return (await c.query(`SELECT count(*)::int AS n FROM lms_results WHERE ${scope} AND student=$6 AND item=$7`,
    [...keys(s),student,id])).rows[0].n as number;
}
export async function record(c:Client,s:Class,student:string,id:string,attempt:number,score?:number,answers?:number[],indices?:number[]){
  await c.query(`INSERT INTO lms_results(institution_id,campus_id,year_id,section,subject,student,item,attempt,score,total,answers,question_indices)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,[...keys(s),student,id,attempt,score,answers?.length,JSON.stringify(answers),JSON.stringify(indices)]);
}
export async function evidence(c:Client,s:Class,student:string){
  return (await c.query(`SELECT i.kind,r.item,r.attempt,q->>'topic' AS topic,q->>'prompt' AS prompt,
      (q->>'correct')::int=a.answer::int AS correct
    FROM lms_results r JOIN lms_items i ON i.id=r.item AND i.institution_id=$1 AND i.campus_id=$2
      AND i.year_id=$3 AND i.section=$4 AND i.subject=$5
    CROSS JOIN LATERAL jsonb_array_elements_text(r.answers) WITH ORDINALITY a(answer,n)
    CROSS JOIN LATERAL (SELECT i.body->'questions'->coalesce((r.question_indices->>((n-1)::int))::int,(n-1)::int) AS q) selected
    WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.year_id=$3 AND r.section=$4 AND r.subject=$5
      AND r.student=$6 AND i.kind IN ('Practice','Diagnostic','Adaptive')
    ORDER BY r.recorded,r.item,r.attempt,n`,[...keys(s),student])).rows;
}
export async function progress(c:Client,s:Class){
  return (await c.query(`WITH latest AS (
      SELECT DISTINCT ON (r.student,r.item) r.student,r.item,r.score,r.total,r.recorded
      FROM lms_results r JOIN lms_items i ON i.id=r.item AND i.institution_id=$1 AND i.campus_id=$2 AND i.state='Published'
      WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.year_id=$3 AND r.section=$4 AND r.subject=$5
      ORDER BY r.student,r.item,r.attempt DESC)
    SELECT st.id,st.full_name AS name,st.admission_number AS code,count(l.item)::int AS completed,
      round(100.0*sum(l.score)/nullif(sum(l.total),0))::int AS percent,max(l.recorded) AS latest
    FROM students st LEFT JOIN latest l ON l.student=st.id
    WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.is_active AND NOT st.soft_deleted
    AND EXISTS(SELECT FROM student_academic_details d WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.academic_year_id=$3
      AND d.campus_course_section_id=$4 AND d.student_id=st.id AND d.is_current AND d.is_active)
    GROUP BY st.id ORDER BY completed,st.full_name`,keys(s))).rows;
}
// Caller holds the enrollment lock, so parallel tabs cannot bypass the cooldown.
export async function tutorVisit(c:Client,s:Class,student:string,id:string){
  const recent=await c.query(`SELECT 1 FROM lms_tutor_usage WHERE institution_id=$1 AND campus_id=$2
    AND student=$3 AND last_used>clock_timestamp()-interval '3 seconds' LIMIT 1`,[s.institutionId,s.campusId,student]);
  if(recent.rowCount)throw new SetupConflict('Please wait a few seconds before asking again.');
  return (await c.query(`INSERT INTO lms_tutor_usage(institution_id,campus_id,year_id,section,subject,student,item,last_used)
    VALUES($1,$2,$3,$4,$5,$6,$7,clock_timestamp())
    ON CONFLICT(institution_id,campus_id,year_id,section,subject,student,item)
    DO UPDATE SET requests=lms_tutor_usage.requests+1,last_used=clock_timestamp() RETURNING requests`,
    [...keys(s),student,id])).rows[0].requests as number;
}
export async function reading(c:Client,s:Class,student:string,item:string){
  return (await c.query(`SELECT revision,progress FROM lms_reading_progress
    WHERE ${scope} AND student=$6 AND item=$7`,[...keys(s),student,item])).rows[0];
}
export async function track(c:Client,s:Class,student:string,item:string,progress:object){
  await c.query(`INSERT INTO lms_reading_progress(institution_id,campus_id,year_id,section,subject,student,item,progress)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT(institution_id,campus_id,year_id,section,subject,student,item)
    DO UPDATE SET revision=lms_reading_progress.revision+1,progress=excluded.progress,updated_at=clock_timestamp()`,
    [...keys(s),student,item,progress]);
}
export async function readingSummary(c:Client,s:Class,student:string){
  return (await c.query(`SELECT item,progress->'percent' AS percent,progress->'comprehension' AS comprehension,
    progress->'mastered' AS mastered,progress->'words' AS words,progress->'spelling' AS spelling,updated_at
    FROM lms_reading_progress WHERE ${scope} AND student=$6`,[...keys(s),student])).rows;
}
export async function audit(c:Client,s:Class,a:Actor,action:string,id:string){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','LMS',$5,now())`,[s.institutionId,a.accountId,a.profileId,
    'LMS_'+action.toUpperCase(),JSON.stringify({campus:s.campusId,year:s.yearId,section:s.section,subject:s.subject,id})]);
}
