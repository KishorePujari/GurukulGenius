import type {Client} from './people-import.js';
import type {TenantAccessProfile as Actor} from '../services/tenant-access-service.js';
export type Scope={institutionId:string;campusId:string|null};
export type Entry={kind:string;title:string;authority:string;owner:string;due:string};
const keys=(s:Scope)=>[s.institutionId,s.campusId];
const match='g.institution_id=$1 AND g.campus_id IS NOT DISTINCT FROM $2::uuid';
const today="(now() AT TIME ZONE 'Asia/Kolkata')::date";

export async function switches(c:Client,institution:string,feature='GOVERNANCE'){
  return (await c.query(`SELECT scope_type,scope_ref_id,is_enabled FROM feature_flags
    WHERE feature_code=$2 AND ((scope_type='PRODUCT' AND scope_ref_id IS NULL)
      OR (scope_type='INSTITUTION' AND scope_ref_id=$1) OR (scope_type='CAMPUS' AND scope_ref_id IN
      (SELECT id FROM campuses WHERE institution_id=$1 AND is_active)))
    UNION ALL SELECT 'PRODUCT',NULL,false WHERE NOT school_plan_allows($1,$2)
    ORDER BY is_enabled ASC`,[institution,feature])).rows;
}
export async function owners(c:Client,s:Scope){
  return (await c.query(`SELECT DISTINCT p.id,p.display_name AS name FROM auth_profiles p
    JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active
    WHERE p.institution_id=$1 AND p.is_active AND (r.role_code IN ('SUPER_ADMIN','CHAIRMAN_FOUNDER','COMPANY_CEO')
      OR ($2::uuid IS NOT NULL AND r.role_code IN ('PRINCIPAL','VICE_PRINCIPAL','CAMPUS_ADMIN')
      AND (p.campus_id=$2 OR EXISTS(SELECT FROM auth_profile_campuses pc WHERE pc.profile_id=p.id AND pc.campus_id=$2 AND pc.is_active))))
    ORDER BY name,p.id`,keys(s))).rows;
}
const fields=`g.id,g.kind,g.title,g.authority,g.due::text AS due,g.owner,p.display_name AS responsible,
  g.state,g.revision,g.due-${today} AS days,g.delivery`;
const join='FROM governance_items g LEFT JOIN auth_profiles p ON p.id=g.owner AND p.institution_id=g.institution_id';
export async function list(c:Client,s:Scope,page:number,month?:string){
  const args=[...keys(s),month?month+'-01':null];
  const filter=`${match} AND ($3::date IS NULL OR (g.due>=$3 AND g.due<$3::date+interval '1 month'))`;
  const stats=(await c.query(`SELECT count(*)::int AS total,count(*) FILTER(WHERE state<>'Closed')::int AS open,
    count(*) FILTER(WHERE state<>'Closed' AND due<${today})::int AS overdue,
    count(*) FILTER(WHERE state<>'Closed' AND due BETWEEN ${today} AND ${today}+30)::int AS soon
    FROM governance_items g WHERE ${filter}`,args)).rows[0];
  const rows=(await c.query(`SELECT ${fields} ${join} WHERE ${filter}
    ORDER BY ($3::date IS NULL AND g.state='Closed'),g.due,g.id LIMIT 25 OFFSET $4`,[...args,(page-1)*25])).rows;
  return {stats,rows};
}
export async function get(c:Client,s:Scope,id:string,lock=false){
  return (await c.query(`SELECT ${fields} ${join} WHERE ${match} AND g.id=$3 ${lock?'FOR UPDATE OF g':''}`,[...keys(s),id])).rows[0];
}
export async function history(c:Client,s:Scope,id:string){
  return (await c.query(`SELECT id,revision,action,due::text,notes,mime,created_at FROM governance_events g
    WHERE ${match} AND item_id=$3 ORDER BY revision DESC`,[...keys(s),id])).rows;
}
import {readEvidence,storeEvidence} from './managed-evidence.js';
export async function file(c:Client,s:Scope,id:string,key:string){
  return readEvidence(c,s,(await c.query(`SELECT managed_path,mime,pgp_sym_decrypt_bytea(encrypted,$4) AS bytes FROM governance_events g
    WHERE ${match} AND id=$3 AND (encrypted IS NOT NULL OR managed_path IS NOT NULL)`,[...keys(s),id,key])).rows[0],key);
}
export async function audit(c:Client,s:Scope,a:Actor,action:string,id:string){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,'GOVERNANCE_CHANGE','SUCCESS','GOVERNANCE',$4,now())`,
    [s.institutionId,a.accountId,a.profileId,JSON.stringify({action,id,campusId:s.campusId})]);
}
export async function save(c:Client,s:Scope,a:Actor,v:Entry,action:string,state:string,notes:string,
  attachment?:{bytes:Buffer;mime:string;key:string},id?:string){
  const row=id?(await c.query(`UPDATE governance_items g SET owner=$4,due=$5,state=$6,revision=revision+1,
    next_check=CASE WHEN $6='Closed' THEN NULL ELSE now() END,
    last_notice=CASE WHEN due=$5 AND owner=$4 THEN last_notice END,delivery=null
    WHERE ${match} AND id=$3 RETURNING id,revision`,[...keys(s),id,v.owner,v.due,state])).rows[0]:
    (await c.query(`INSERT INTO governance_items(institution_id,campus_id,kind,title,authority,owner,due)
    VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,revision`,[...keys(s),v.kind,v.title,v.authority,v.owner,v.due])).rows[0];
  const path=attachment?await storeEvidence(c,s,'governance_events',a.profileId,attachment.bytes,attachment.key):null;
  await c.query(`INSERT INTO governance_events(institution_id,campus_id,item_id,revision,action,due,owner,actor,notes,mime,managed_path)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [...keys(s),row.id,row.revision,action,v.due,v.owner,a.profileId,notes,attachment?.mime,path]);
  await audit(c,s,a,action,row.id);
  return row;
}
// Global worker claim only. All record reads and writes after claiming use the locked tenant key.
export async function claim(c:Client){
  const job=(await c.query(`SELECT institution_id AS "institutionId",campus_id AS "campusId",id,owner AS "profileId",
    due::text,due-${today} AS days,last_notice::text FROM governance_items WHERE next_check<=now() AND state<>'Closed'
    ORDER BY next_check LIMIT 1 FOR UPDATE SKIP LOCKED`)).rows[0];
  if(job)await c.query('SAVEPOINT governance_notice');
  return job;
}
export async function finish(c:Client,s:Scope&{id:string},status:string,notice:string|null,next:string|null){
  if(status==='Retry')await c.query('ROLLBACK TO SAVEPOINT governance_notice');
  await c.query(`UPDATE governance_items g SET delivery=$4,last_notice=$5,
    next_check=CASE WHEN $4='Retry' THEN now()+interval '15 minutes'
      WHEN $4='Paused' THEN now()+interval '1 day'
      ELSE ($6::date+time '08:00') AT TIME ZONE 'Asia/Kolkata' END
    WHERE ${match} AND id=$3`,[...keys(s),s.id,status,notice,next]);
}
