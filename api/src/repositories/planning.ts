import type {Client} from './people-import.js';
import {SetupConflict} from './onboarding.js';
import type {Scope} from './timetable.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';

type Class=Scope & {section:string;subject:string};
type Unit={title:string;objective:string;target:number;due:string};
type Lesson={unit:string;teacher:string;day:string;period:number;topic:string;activity:string};
const keys=(s:Class)=>[s.institutionId,s.campusId,s.yearId,s.section,s.subject];
const scope='institution_id=$1 AND campus_id=$2 AND year_id=$3 AND section=$4 AND subject=$5';

export async function units(c:Client,s:Class,drafts:boolean){
  return (await c.query(`SELECT u.id,u.title,u.objective,u.due::text,u.target,u.version,u.published,
    count(l.id) FILTER(WHERE l.state='Completed')::int AS done,
    count(l.id) FILTER(WHERE l.state='Planned')::int AS planned
    FROM planning_units u LEFT JOIN planning_lessons l ON l.unit=u.id AND l.institution_id=$1 AND l.campus_id=$2 AND l.year_id=$3
    WHERE u.institution_id=$1 AND u.campus_id=$2 AND u.year_id=$3 AND u.section=$4 AND u.subject=$5
      AND (u.published OR $6) GROUP BY u.id ORDER BY u.due,u.title`,[...keys(s),drafts])).rows as
    Array<Unit & {id:string;published:boolean;version:number;done:number;planned:number}>;
}
export async function lessons(c:Client,s:Class,staff:string[]|null){
  return (await c.query(`SELECT l.id,l.unit,l.teacher,t.full_name AS name,l.day::text,l.period,l.topic,l.activity,l.state,
    l.reflection,l.version,l.missed_reason AS reason,l.recovery_of AS original,
    r.state AS recovery,r.day::text AS "recoveryDay",
    (SELECT jsonb_agg(jsonb_build_object('assessed',p.assessed,'support',p.support,'note',p.note,'at',p.recorded_at)
      ORDER BY p.revision DESC) FROM planning_checkpoints p WHERE p.institution_id=$1 AND p.campus_id=$2
      AND p.year_id=$3 AND p.lesson_id=l.id) AS checks
    FROM planning_lessons l JOIN staff t ON t.id=l.teacher AND t.institution_id=$1
    LEFT JOIN planning_lessons r ON r.institution_id=$1 AND r.campus_id=$2 AND r.year_id=$3
      AND r.recovery_of=l.id AND r.state<>'Cancelled'
    WHERE l.institution_id=$1 AND l.campus_id=$2 AND l.year_id=$3 AND l.section=$4 AND l.subject=$5
      AND ($6::uuid[] IS NULL OR l.teacher=ANY($6)) ORDER BY l.day,l.period`,[...keys(s),staff])).rows;
}
export async function progress(c:Client,s:Scope,staff:string[]|null,today:string){
  return (await c.query(`SELECT t.id,t.full_name AS name,count(*)::int AS total,
    count(*) FILTER(WHERE l.state='Completed')::int AS completed,
    count(*) FILTER(WHERE l.state='Planned' AND l.day<$5)::int AS overdue,
    max(l.day) FILTER(WHERE l.state='Completed')::text AS latest
    FROM planning_lessons l JOIN staff t ON t.id=l.teacher AND t.institution_id=$1
    WHERE l.institution_id=$1 AND l.campus_id=$2 AND l.year_id=$3 AND l.state<>'Cancelled'
      AND ($4::uuid[] IS NULL OR l.teacher=ANY($4)) GROUP BY t.id ORDER BY overdue DESC,name`,
    [s.institutionId,s.campusId,s.yearId,staff,today])).rows as
    Array<{id:string;name:string;total:number;completed:number;overdue:number;latest:string|null}>;
}
export async function saveUnit(c:Client,s:Class,p:Unit,id?:string,version?:number){
  const args=[...keys(s),p.title,p.objective,p.due,p.target];
  return (id?await c.query(`UPDATE planning_units SET title=$6,objective=$7,due=$8,target=$9,version=version+1
    WHERE ${scope} AND id=$10 AND version=$11 AND NOT published RETURNING id`,[...args,id,version]):
    await c.query(`INSERT INTO planning_units(institution_id,campus_id,year_id,section,subject,title,objective,due,target)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,args)).rows[0]?.id;
}
export async function draft(c:Client,s:Class,id:string,version:number,publish:boolean){
  const statement=publish?'UPDATE planning_units SET published=true,version=version+1':'DELETE FROM planning_units';
  return (await c.query(`${statement} WHERE ${scope} AND id=$6 AND version=$7 AND NOT published RETURNING id`,
    [...keys(s),id,version])).rows[0]?.id;
}
export async function plan(c:Client,s:Class,p:Lesson,original?:string){
  const conflict=await c.query(`SELECT FROM intervention_lessons WHERE institution_id=$1 AND day=$7 AND period=$8
    AND state<>'Cancelled' AND ((teacher=$6 AND (campus_id<>$2 OR year_id<>$3 OR section<>$4 OR subject<>$5))
      OR (campus_id=$2 AND section=$4 AND (teacher<>$6 OR subject<>$5))) LIMIT 1`,[...keys(s),p.teacher,p.day,p.period]);
  if(conflict.rowCount)throw new SetupConflict('A remedial lesson is already scheduled for this period.');
  return (await c.query(`INSERT INTO planning_lessons(institution_id,campus_id,year_id,section,subject,unit,teacher,day,period,topic,activity,recovery_of)
    SELECT $1,$2,$3,$4,$5,id,$7,$8,$9,$10,$11,$12 FROM planning_units WHERE ${scope} AND id=$6 AND published RETURNING id`,
    [...keys(s),p.unit,p.teacher,p.day,p.period,p.topic,p.activity,original])).rows[0]?.id;
}
export async function currentLesson(c:Client,s:Class,id:string,version:number){
  return (await c.query(`SELECT teacher,day::text,period,state,unit,topic,recovery_of FROM planning_lessons WHERE ${scope}
    AND id=$6 AND version=$7 FOR UPDATE`,[...keys(s),id,version])).rows[0];
}
export async function finish(c:Client,s:Class,id:string,reflection?:string,reason?:string){
  await c.query(`UPDATE planning_lessons SET state=$7,reflection=$8,missed_reason=$9,version=version+1,recorded_at=now()
    WHERE ${scope} AND id=$6 AND state='Planned'`,[...keys(s),id,reflection?'Completed':'Cancelled',reflection,reason]);
}
export async function revise(c:Client,s:Class,id:string){
  await c.query(`UPDATE planning_lessons SET version=version+1 WHERE ${scope} AND id=$6`,[...keys(s),id]);
}
export async function checkpoint(c:Client,s:Class,a:TenantAccessProfile,id:string,p:{assessed:number;support:number;note:string}){
  await c.query(`INSERT INTO planning_checkpoints(institution_id,campus_id,year_id,section,subject,unit,lesson_id,
    revision,assessed,support,note,recorded_by)
    SELECT $1,$2,$3,$4,$5,unit,id,version,$7,$8,$9,$10 FROM planning_lessons WHERE ${scope} AND id=$6`,
    [...keys(s),id,p.assessed,p.support,p.note,a.profileId]);
  await revise(c,s,id);
}
export async function audit(c:Client,s:Class,a:TenantAccessProfile,action:string,id:string){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','ACADEMICS',$5,now())`,[s.institutionId,a.accountId,a.profileId,
    'PLANNING_'+action.toUpperCase(),JSON.stringify({...s,id})]);
}
