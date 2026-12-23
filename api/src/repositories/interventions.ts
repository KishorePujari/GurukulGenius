import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';

export type Context=Scope & {section:string;subject:string;student:string};
const keys=(s:Context)=>[s.institutionId,s.campusId,s.yearId,s.section,s.subject,s.student];
const scope='institution_id=$1 AND campus_id=$2 AND year_id=$3 AND section=$4 AND subject=$5 AND student=$6';
export async function plans(c:Client,s:Context,key:string,id?:string){
  return (await c.query(`SELECT p.id,p.version,p.due::text,p.closed_at AS closed,
    pgp_sym_decrypt(p.details,$7)::jsonb AS details,
    coalesce((SELECT jsonb_agg(jsonb_build_object('id',l.id,'day',l.day,'period',l.period,'teacher',l.teacher,
      'name',t.full_name,'state',l.state,'activity',pgp_sym_decrypt(l.activity,$7)) ORDER BY l.day,l.period)
      FROM intervention_lessons l JOIN staff t ON t.id=l.teacher AND t.institution_id=$1
      WHERE l.institution_id=$1 AND l.campus_id=$2 AND l.plan=p.id),'[]') AS lessons,
    coalesce((SELECT jsonb_agg(pgp_sym_decrypt(r.details,$7)::jsonb ||
      jsonb_build_object('recorded',r.recorded_at,'lesson',r.lesson) ORDER BY r.revision DESC)
      FROM intervention_reviews r WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.plan=p.id),'[]') AS reviews
    FROM planning_interventions p WHERE ${scope} AND ($8::uuid IS NULL OR p.id=$8)
    ORDER BY p.closed_at NULLS FIRST,p.due,p.id`,[...keys(s),key,id])).rows as Array<{
      id:string;version:number;due:string;closed:string|null;details:{goal:string;topic:string;baseline:number;target:number};
      lessons:{id:string;day:string;period:number;teacher:string;state:string}[];reviews:{score:number}[]}>;
}
export async function create(c:Client,s:Context,actor:string,key:string,p:{topic:string;goal:string;baseline:number;target:number;due:string}){
  return (await c.query(`INSERT INTO planning_interventions(institution_id,campus_id,year_id,section,subject,student,
    author,details,topic_key,due) VALUES($1,$2,$3,$4,$5,$6,$7,pgp_sym_encrypt($8,$9),hmac($10,$9,'sha256'),$11) RETURNING id`,
    [...keys(s),actor,JSON.stringify(p),key,s.student+':'+p.topic.toLowerCase().replace(/\s+/g,' '),p.due])).rows[0].id as string;
}
export async function schedule(c:Client,s:Context,id:string,key:string,p:{teacher:string;day:string;period:number;activity:string}){
  return (await c.query(`INSERT INTO intervention_lessons(institution_id,campus_id,year_id,section,subject,student,plan,
    teacher,day,period,activity)
    SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,pgp_sym_encrypt($11,$12)
    WHERE NOT EXISTS(SELECT FROM intervention_lessons WHERE institution_id=$1 AND day=$9 AND period=$10
      AND state<>'Cancelled' AND teacher=$8 AND (campus_id<>$2 OR year_id<>$3 OR section<>$4 OR subject<>$5))
    AND NOT EXISTS(SELECT FROM planning_lessons WHERE institution_id=$1 AND day=$9 AND period=$10 AND state<>'Cancelled'
      AND ((teacher=$8 AND (campus_id<>$2 OR year_id<>$3 OR section<>$4 OR subject<>$5))
        OR (campus_id=$2 AND section=$4 AND (teacher<>$8 OR subject<>$5)))) RETURNING id`,
    [...keys(s),id,p.teacher,p.day,p.period,p.activity,key])).rowCount;
}
export async function finish(c:Client,s:Context,id:string,lesson:string,cancel:boolean){
  return (await c.query(`UPDATE intervention_lessons SET state=$9 WHERE ${scope} AND plan=$7 AND id=$8 AND state='Planned'`,
    [...keys(s),id,lesson,cancel?'Cancelled':'Completed'])).rowCount;
}
export async function review(c:Client,s:Context,id:string,key:string,actor:string,revision:number,
  p:{score:number;feedback:string;lesson?:string}){
  await c.query(`INSERT INTO intervention_reviews(institution_id,campus_id,year_id,section,subject,student,plan,
    author,revision,lesson,details) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,pgp_sym_encrypt($11,$12))`,
    [...keys(s),id,actor,revision,p.lesson,JSON.stringify(p),key]);
}
export async function advance(c:Client,s:Context,id:string,version:number,close:boolean){
  return (await c.query(`UPDATE planning_interventions SET version=version+1,closed_at=CASE WHEN $9 THEN now() END
    WHERE ${scope} AND id=$7 AND version=$8 AND closed_at IS NULL
      AND (NOT $9 OR (next_followup IS NULL AND escalated_at IS NULL))`,[...keys(s),id,version,close])).rowCount;
}
