import type {Client} from './people-import.js';
import type {TenantAccessProfile as Actor} from '../services/tenant-access-service.js';
import {env} from '../config.js';

export type Scope={institutionId:string;campusId:string;student?:string};
const keys=(s:Scope)=>[s.institutionId,s.campusId];
const scope='institution_id=$1 AND campus_id=$2';
const active="state IN ('Open','In progress')";
const escalated=`(${active} AND (escalated OR due<=now()))`;
const columns=`id,number,priority,department,state,revision,created_at,updated_at,due,resolved_at,rating,
 ${escalated} AS elevated,agent IS NOT NULL AS assigned`;

export async function create(c:Client,s:Scope,a:Actor,p:{title:string;department:string;priority:string}){
  return (await c.query(`INSERT INTO support_cases(institution_id,campus_id,requester,student,title,department,priority,due)
    VALUES($1,$2,$3,$4,pgp_sym_encrypt($5,$6),$7,$8,now()+CASE WHEN $8='Urgent' THEN interval '24 hours'
    ELSE interval '72 hours' END) RETURNING id`,[...keys(s),a.accountId,s.student,p.title,env.STUDENT_PII_SECRET,p.department,p.priority])).rows[0].id;
}
export async function list(c:Client,s:Scope,a:Actor,queues:string[],view:string,status:string,page:number){
  const filter=`${scope} AND CASE WHEN $6='Mine' THEN requester=$3 AND student IS NOT DISTINCT FROM $4::uuid
    ELSE department=ANY($5::text[]) AND ($6<>'Escalated' OR ${escalated}) END`;
  const args=[...keys(s),a.accountId,s.student,queues,view,status];
  const stats=(await c.query(`SELECT count(*) FILTER(WHERE $7='All' OR state=$7)::int AS total,
    count(*) FILTER(WHERE ${active})::int AS active,count(*) FILTER(WHERE ${escalated})::int AS escalations,
    count(*) FILTER(WHERE resolved_at IS NOT NULL)::int AS resolved,round(avg(rating),1) AS satisfaction
    FROM support_cases WHERE ${filter}`,args)).rows[0];
  const tickets=(await c.query(`SELECT ${columns},pgp_sym_decrypt(title,$8) AS title,agent=$3 AS claimed,
    requester=$3 AND student IS NOT DISTINCT FROM $4::uuid AS own
    FROM support_cases WHERE ${filter} AND ($7='All' OR state=$7)
    ORDER BY elevated DESC,updated_at DESC,id LIMIT 20 OFFSET $9`,[...args,env.STUDENT_PII_SECRET,page*20])).rows;
  return {stats,tickets};
}
export async function ticket(c:Client,s:Scope,a:Actor,queues:string[],id:string,write:boolean){
  return (await c.query(`SELECT ${columns},pgp_sym_decrypt(title,$6) AS title,agent=$3 AS claimed,
    (SELECT st.full_name FROM students st WHERE st.institution_id=$1 AND st.campus_id=$2
      AND st.id=support_cases.student) AS learner,
    requester=$3 AND student IS NOT DISTINCT FROM $4::uuid AS own
    FROM support_cases WHERE ${scope} AND id=$7 AND
    ((requester=$3 AND student IS NOT DISTINCT FROM $4::uuid) OR department=ANY($5::text[]))
    `+(write?'FOR UPDATE':'FOR SHARE'),[...keys(s),a.accountId,s.student,queues,env.STUDENT_PII_SECRET,id])).rows[0];
}
export async function history(c:Client,s:Scope,id:string){
  return (await c.query(`SELECT e.action,e.created_at,e.actor=t.requester AS requester,
    pgp_sym_decrypt(e.message,$4) AS message FROM support_case_events e JOIN support_cases t
    ON t.institution_id=$1 AND t.campus_id=$2 AND t.id=e.ticket
    WHERE e.institution_id=$1 AND e.campus_id=$2 AND e.ticket=$3 ORDER BY e.revision`,
    [...keys(s),id,env.STUDENT_PII_SECRET])).rows;
}
export async function change(c:Client,s:Scope,a:Actor,id:string,action:string,p:{department?:string;rating?:number}){
  return (await c.query(`UPDATE support_cases SET updated_at=clock_timestamp(),revision=revision+1,
    state=CASE $4 WHEN 'claim' THEN 'In progress' WHEN 'route' THEN 'Open' WHEN 'resolve' THEN 'Resolved'
      WHEN 'rate' THEN 'Closed' WHEN 'reopen' THEN 'Open' ELSE state END,
    agent=CASE WHEN $4 IN ('claim','resolve') THEN $5::uuid WHEN $4 IN ('route','reopen') THEN NULL ELSE agent END,
    department=coalesce($6,department),rating=coalesce($7,rating),escalated=escalated OR $4 IN ('escalate','reopen'),
    resolved_at=CASE $4 WHEN 'resolve' THEN clock_timestamp() WHEN 'reopen' THEN NULL ELSE resolved_at END
    WHERE ${scope} AND id=$3 RETURNING revision`,[...keys(s),id,action,a.accountId,p.department,p.rating])).rows[0].revision;
}
export async function log(c:Client,s:Scope,a:Actor,id:string|null,action:string,revision?:number,message=''){
  if(revision!==undefined)await c.query(`INSERT INTO support_case_events(institution_id,campus_id,ticket,actor,action,revision,message)
    VALUES($1,$2,$3,$4,$5,$6,pgp_sym_encrypt($7,$8))`,[...keys(s),id,a.accountId,action,revision,message,env.STUDENT_PII_SECRET]);
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','SUPPORT',$5,now())`,[s.institutionId,a.accountId,a.profileId,
    'SUPPORT_'+action.toUpperCase(),JSON.stringify({campus:s.campusId,id,revision})]);
}
export async function readOnly(c:Client,s:Scope){
  const row=await c.query(`SELECT code FROM institutions WHERE id=$1 AND is_active
    AND launch_state NOT IN ('SUSPENDED','ARCHIVED') FOR SHARE`,[s.institutionId]);
  return !row.rowCount||row.rows[0].code===env.DEMO_INSTITUTION_CODE;
}
