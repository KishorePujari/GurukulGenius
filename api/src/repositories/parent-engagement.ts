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
  await c.query(`UPDATE intervention_home SET next_check=NULL WHERE ${where} AND next_check IS NOT NULL`,args);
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
