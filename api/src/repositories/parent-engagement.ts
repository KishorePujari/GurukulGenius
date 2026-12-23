import type {Client} from './people-import.js';
import type {Context} from './interventions.js';

const keys=(s:Context)=>[s.institutionId,s.campusId,s.yearId,s.section,s.subject,s.student];
const scope='institution_id=$1 AND campus_id=$2 AND year_id=$3 AND section=$4 AND subject=$5 AND student=$6';
const where=scope+' AND plan=$7';

export async function history(c:Client,s:Context,key:string,parent:string|null,student:boolean){
  const rows=await c.query(`SELECT plan,kind,id,created_at AS at,pgp_sym_decrypt(note,$7) AS note,
    due::text,finished_at AS finished,withdrawn
    FROM intervention_home WHERE ${scope} AND (kind='practice' OR
      (NOT $9 AND kind IN ('feedback','ack') AND ($8::uuid IS NULL OR actor=$8)))
    ORDER BY due,created_at DESC,id`,[...keys(s),key,parent,student]);
  type Item={id:string;at:Date;note:string|null;due:string|null;finished:Date|null;withdrawn:boolean};
  const map=new Map<string,Record<'practice'|'feedback'|'ack',Item[]>>();
  for(const {plan,kind,...item} of rows.rows as (Item & {plan:string;kind:'practice'|'feedback'|'ack'})[]){
    if(!map.has(plan))map.set(plan,{practice:[],feedback:[],ack:[]});
    map.get(plan)![kind].push(item);
  }
  return map;
}

export async function record(c:Client,s:Context,id:string,actor:string,key:string,
  kind:'ack'|'request'|'practice'|'feedback',note?:string,due?:string){
  return (await c.query(`INSERT INTO intervention_home(institution_id,campus_id,year_id,section,subject,student,plan,
    actor,kind,note,due,next_check) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,pgp_sym_encrypt($10,$11),$12,
    ($12::date+time '08:00') AT TIME ZONE 'Asia/Kolkata') ON CONFLICT DO NOTHING RETURNING id`,
    [...keys(s),id,actor,kind,note,key,due])).rowCount;
}
export async function finish(c:Client,s:Context,id:string,task:string,actor:string,withdraw:boolean){
  return (await c.query(`UPDATE intervention_home SET finished_by=$9,finished_at=now(),withdrawn=$10,next_check=NULL
    WHERE ${where} AND id=$8 AND kind='practice' AND finished_at IS NULL`,[...keys(s),id,task,actor,withdraw])).rowCount;
}
export async function close(c:Client,s:Context,id:string){
  const args=[...keys(s),id];
  if((await c.query(`SELECT 1 FROM intervention_home WHERE ${where} AND kind='practice' AND finished_at IS NULL LIMIT 1`,args)).rowCount)return false;
  await c.query(`UPDATE lms_parent_meetings SET state='Cancelled',revision=revision+1 WHERE institution_id=$1 AND campus_id=$2
    AND year_id=$3 AND section=$4 AND subject=$5 AND invited=$6 AND plan=$7 AND state='Open'`,args);
  await c.query(`UPDATE intervention_home SET next_check=NULL,teacher_check=NULL WHERE ${where} AND (next_check IS NOT NULL OR teacher_check IS NOT NULL)`,args);
  return true;
}

type Reminder=Context & {id:string;today:string};
export async function reminders(c:Client,j:Reminder){
  const args=[...keys(j),j.id];
  const due=await c.query(`UPDATE intervention_home SET next_check=CASE WHEN due+3>$8::date
    THEN (due+3+time '08:00') AT TIME ZONE 'Asia/Kolkata' END
    WHERE ${where} AND next_check<=now() AND finished_at IS NULL RETURNING kind,due+3 >= $8::date AS current_day`,[...args,j.today]);
  const active=(due.rows as {kind:string;current_day:boolean}[]).filter(r=>r.current_day);
  if(!active.length)return null;
  if(active.some(r=>r.kind==='practice'))return new Set<string>();
  const ack=await c.query(`SELECT actor FROM intervention_home WHERE ${where} AND kind='ack'`,args);
  return new Set<string>(ack.rows.map((r:{actor:string})=>r.actor));
}
export async function retry(c:Client,j:Reminder){
  await c.query(`UPDATE intervention_home SET next_check=now()+interval '30 minutes' WHERE ${where} AND next_check<=now()`,[...keys(j),j.id]);
}

export async function monitoring(c:Client,s:Omit<Context,'student'>,students:string[],parents:{id:string;student:string}[],today:string){
  const result=await c.query(`WITH links AS (SELECT * FROM unnest($7::uuid[],$8::uuid[]) AS l(student,actor)),
    items AS (SELECT h.*, (finished_at AT TIME ZONE 'Asia/Kolkata')::date AS completed,
      (SELECT count(*) FROM links l WHERE l.student=h.student) AS expected,
      (SELECT count(*) FROM links l WHERE l.student=h.student AND EXISTS (
        SELECT FROM intervention_home a WHERE a.institution_id=$1 AND a.plan=h.plan AND a.actor=l.actor AND a.kind='ack')) AS received
      FROM intervention_home h JOIN planning_interventions p ON p.institution_id=h.institution_id AND p.id=h.plan
      WHERE h.institution_id=$1 AND h.campus_id=$2 AND h.year_id=$3 AND h.section=$4 AND h.subject=$5
        AND h.student=ANY($6::uuid[]) AND p.closed_at IS NULL AND NOT h.withdrawn AND h.kind IN ('request','practice'))
    SELECT student,plan,coalesce(max(expected) FILTER(WHERE kind='request'),0)::int AS expected,
      coalesce(max(received) FILTER(WHERE kind='request'),0)::int AS received,
      bool_or(kind='request' AND expected=0) AS unlinked,
      count(*) FILTER(WHERE kind='practice' AND due<$9)::int AS due,
      count(*) FILTER(WHERE kind='practice' AND due<$9 AND completed<=due)::int AS timely,
      count(*) FILTER(WHERE kind='practice' AND due<$9 AND completed>due)::int AS late,
      count(*) FILTER(WHERE kind='practice' AND due<$9 AND completed IS NULL)::int AS overdue,
      bool_or(flagged_at IS NOT NULL AND contacted_at IS NULL AND finished_at IS NULL AND
        (kind='practice' OR expected=0 OR received<expected)) AS pending,
      max(flagged_at) FILTER(WHERE contacted_at IS NULL AND finished_at IS NULL AND
        (kind='practice' OR expected=0 OR received<expected)) AS flagged,
      max(contacted_at) AS contacted
    FROM items GROUP BY student,plan`,[s.institutionId,s.campusId,s.yearId,s.section,s.subject,students,
      parents.map(p=>p.student),parents.map(p=>p.id),today]);
  return result.rows as {student:string;plan:string;pending:boolean;flagged:Date|null}[];
}

export async function contact(c:Client,s:Context,id:string,actor:string){
  return (await c.query(`UPDATE intervention_home SET contacted_by=$8,contacted_at=now()
    WHERE ${where} AND flagged_at IS NOT NULL AND contacted_at IS NULL AND finished_at IS NULL`,[...keys(s),id,actor])).rowCount;
}

export async function flag(c:Client,j:Reminder,parents:string[]){
  const result=await c.query(`UPDATE intervention_home h SET teacher_check=NULL,flagged_at=CASE WHEN
    kind='practice' OR cardinality($8::uuid[])=0 OR EXISTS(SELECT FROM unnest($8::uuid[]) l(actor) WHERE NOT EXISTS(
      SELECT FROM intervention_home a WHERE a.institution_id=$1 AND a.plan=h.plan AND a.actor=l.actor AND a.kind='ack'))
    THEN now() END WHERE ${where} AND teacher_check<=now() AND finished_at IS NULL AND flagged_at IS NULL RETURNING flagged_at`,
    [...keys(j),j.id,parents]);
  return result.rows.some((r:{flagged_at:Date|null})=>!!r.flagged_at);
}
export async function teacherRetry(c:Client,j:Reminder){
  await c.query(`UPDATE intervention_home SET teacher_check=now()+interval '30 minutes' WHERE ${where} AND teacher_check<=now()`,[...keys(j),j.id]);
}
export async function logFlag(c:Client,j:Reminder,sent:number){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,'HOME_FOLLOWUP','SUCCESS','ACADEMICS',$2,now())`,[j.institutionId,{campusId:j.campusId,plan:j.id,sent}]);
}
