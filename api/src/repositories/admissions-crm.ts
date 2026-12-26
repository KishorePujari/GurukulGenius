import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';
import {env} from '../config.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId];
const open="status NOT IN ('Admitted','Rejected','Cancelled')";
export async function rotation(c:Client,s:Scope){
  return (await c.query(`SELECT p.id,p.display_name AS name,count(r.id) FILTER(WHERE ${open})::int AS workload,
    count(r.id) FILTER(WHERE status='Admitted')::int AS admitted
    FROM admission_rotation m JOIN auth_profiles p ON p.id=m.profile_id AND p.institution_id=$1 AND p.is_active
    LEFT JOIN admission_requests r ON r.institution_id=$1 AND r.campus_id=$2 AND r.advisor=m.profile_id
    WHERE m.institution_id=$1 AND m.campus_id=$2 GROUP BY p.id ORDER BY workload,p.id`,keys(s))).rows as
    {id:string;name:string;workload:number;admitted:number}[];
}
export async function policy(c:Client,s:Scope){
  return !!(await c.query('SELECT automate FROM admission_crm_policy WHERE institution_id=$1 AND campus_id=$2',keys(s))).rows[0]?.automate;
}
export async function settings(c:Client,s:Scope,id:string,join?:boolean,automate?:boolean){
  if(join!==undefined){
    await c.query(join?`INSERT INTO admission_rotation SELECT $1,$2,id FROM auth_profiles
      WHERE institution_id=$1 AND id=$3 AND is_active ON CONFLICT DO NOTHING`:
      'DELETE FROM admission_rotation WHERE institution_id=$1 AND campus_id=$2 AND profile_id=$3',[...keys(s),id]);
    await c.query(`UPDATE admission_requests SET crm_check=now(),advisor=NULL,reminded=false,escalated=false,
      version=version+CASE WHEN advisor IS NULL THEN 0 ELSE 1 END
      WHERE institution_id=$1 AND campus_id=$2 AND ${open} AND (advisor IS NULL OR (advisor=$3 AND NOT $4))`,[...keys(s),id,join]);
  }
  if(automate!==undefined){
    await c.query(`INSERT INTO admission_crm_policy VALUES($1,$2,$3) ON CONFLICT(institution_id,campus_id) DO UPDATE SET automate=$3`,[...keys(s),automate]);
    await c.query(`UPDATE admission_requests SET crm_check=now() WHERE institution_id=$1 AND campus_id=$2 AND status IN ('Verified','Waiting')`,keys(s));
  }
}
export async function dashboard(c:Client,s:Scope,advisor:string,filter:string,page:number,finance:boolean){
  const base=`WITH cases AS (SELECT r.id,coalesce(r.section_id,r.offering_id) AS section_id,r.version,r.applicant,r.masked,r.status,r.source,r.advisor,r.callback,r.escalated,
    x.expires,x.accepted,x.paid_at,x.amount, r.created_at, ${open} AS active,
    CASE WHEN r.status='Enquiry' THEN 'Incomplete'
      WHEN r.status='Applied' AND x.amount>0 AND x.paid_at IS NULL THEN 'Payment'
      WHEN r.status='Reserved' THEN 'Documents'
      WHEN r.status='Verified' AND x.expires IS NOT NULL AND x.accepted IS NULL THEN 'Offer'
      WHEN r.status='Verified' AND x.accepted IS NOT NULL THEN 'Accepted'
      WHEN r.status='Waiting' THEN 'Waiting' END AS task
    FROM admission_requests r LEFT JOIN admission_intakes x ON x.request_id=r.id AND x.institution_id=$1 AND x.campus_id=$2
    WHERE r.institution_id=$1 AND r.campus_id=$2)`;
  const metrics=(await c.query(base+` SELECT count(*) AS total,count(*) FILTER(WHERE status='Admitted') AS admitted,
    count(*) FILTER(WHERE active) AS active,count(*) FILTER(WHERE active AND callback<=now()) AS due,
    count(*) FILTER(WHERE active AND advisor IS NULL) AS unassigned,count(*) FILTER(WHERE task='Incomplete') AS incomplete,
    count(*) FILTER(WHERE task='Payment') AS unpaid,count(*) FILTER(WHERE task='Offer') AS offers,
    count(*) FILTER(WHERE task='Waiting') AS waiting,
    CASE WHEN $3 THEN coalesce(sum(amount) FILTER(WHERE paid_at IS NOT NULL),0) END AS collected FROM cases`,[...keys(s),finance])).rows[0];
  const sources=(await c.query(`SELECT source,count(*) AS total,count(*) FILTER(WHERE status='Admitted') AS admitted
    FROM admission_requests WHERE institution_id=$1 AND campus_id=$2 GROUP BY source ORDER BY source`,keys(s))).rows;
  const rows=(await c.query(base+` SELECT id,section_id,version,applicant,masked,status,source,advisor,callback,escalated,expires,task
    FROM cases WHERE active AND ($3='Open' OR task=$3 OR ($3='Mine' AND advisor=$4)
      OR ($3='Unassigned' AND advisor IS NULL) OR ($3='Due' AND callback<=now()) OR ($3='Escalated' AND escalated))
    ORDER BY escalated DESC,callback NULLS LAST,created_at,id LIMIT 26 OFFSET $5`,[...keys(s),filter,advisor,(page-1)*25])).rows;
  return {metrics,sources,items:rows.slice(0,25),more:rows.length>25};
}
export async function log(c:Client,s:Scope,id:string,outcome:string,actor?:string,note?:string){
  await c.query(`INSERT INTO admission_interactions(institution_id,campus_id,request_id,actor,advisor,outcome,note,callback)
    SELECT institution_id,campus_id,id,$4,advisor,$5,pgp_sym_encrypt($6,$7),callback FROM admission_requests
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[...keys(s),id,actor,outcome,note||null,env.STUDENT_PII_SECRET]);
}
export async function history(c:Client,s:Scope,id:string){
  return (await c.query(`SELECT h.created,h.outcome,h.callback,p.display_name AS actor,a.display_name AS advisor,
    pgp_sym_decrypt(h.note,$4) AS note FROM admission_interactions h
    LEFT JOIN auth_profiles p ON p.id=h.actor AND p.institution_id=$1
    LEFT JOIN auth_profiles a ON a.id=h.advisor AND a.institution_id=$1
    WHERE h.institution_id=$1 AND h.campus_id=$2 AND h.request_id=$3 ORDER BY h.created DESC LIMIT 50`,
    [...keys(s),id,env.STUDENT_PII_SECRET])).rows;
}
export async function follow(c:Client,s:Scope,id:string,advisor:string|null,callback:string|null){
  await c.query(`UPDATE admission_requests SET advisor=$4,callback=$5,crm_check=now(),reminded=false,escalated=false,
    version=version+1 WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[...keys(s),id,advisor,callback]);
}
export async function claim(c:Client,s?:Scope){
  return (await c.query(`SELECT r.institution_id AS "institutionId",r.campus_id AS "campusId",r.id,coalesce(r.section_id,r.offering_id) AS section,
    r.offering_id AS offering,
    r.status,r.advisor,r.callback,r.reminded,r.escalated,x.expires,x.accepted,now() AS clock
    FROM admission_requests r JOIN institutions i ON i.id=r.institution_id AND i.is_active AND i.code<>$1
      AND i.launch_state NOT IN ('SUSPENDED','ARCHIVED')
    JOIN campuses cp ON cp.institution_id=i.id AND cp.id=r.campus_id AND cp.is_active
    LEFT JOIN admission_intakes x ON x.request_id=r.id AND x.institution_id=i.id AND x.campus_id=cp.id
    WHERE r.crm_check<=now() AND ${open} AND ($2::uuid IS NULL OR (r.institution_id=$2 AND r.campus_id=$3))
    ORDER BY r.crm_check,r.id LIMIT 1 FOR UPDATE OF i,r SKIP LOCKED`,
    [env.DEMO_INSTITUTION_CODE,s?.institutionId,s?.campusId])).rows[0] as Job|undefined;
}
export type Job=Scope & {id:string;section:string;offering?:string;status:string;advisor:string|null;callback:Date|null;
  reminded:boolean;escalated:boolean;expires:Date|null;accepted:Date|null;clock:Date};
export async function front(c:Client,s:Scope,section:string){
  return (await c.query(`SELECT id FROM admission_requests WHERE institution_id=$1 AND campus_id=$2
    AND coalesce(section_id,offering_id)=$3 AND status='Waiting' ORDER BY waiting_since,created_at,id LIMIT 1`,[...keys(s),section])).rows[0]?.id;
}
export async function advance(c:Client,j:Job,next:Date|null,advisor=j.advisor,reminded=j.reminded,escalated=j.escalated){
  await c.query(`UPDATE admission_requests SET crm_check=$4,version=version+CASE WHEN advisor IS DISTINCT FROM $5 THEN 1 ELSE 0 END,
    advisor=$5,reminded=$6,escalated=$7 WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,
    [...keys(j),j.id,next,advisor,reminded,escalated]);
}
export async function wake(c:Client,s:Scope,section:string){
  await c.query(`UPDATE admission_requests SET crm_check=now() WHERE institution_id=$1 AND campus_id=$2 AND id=(
    SELECT id FROM admission_requests WHERE institution_id=$1 AND campus_id=$2 AND coalesce(section_id,offering_id)=$3 AND status='Waiting'
    ORDER BY waiting_since,created_at,id LIMIT 1)`,[...keys(s),section]);
}
