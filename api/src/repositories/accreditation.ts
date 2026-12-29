import type {Client} from './people-import.js';
import type {Scope} from './governance.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';

const match='q.institution_id=$1 AND q.campus_id IS NOT DISTINCT FROM $2::uuid';
const keys=(s:Scope)=>[s.institutionId,s.campusId];
const fields='id,framework,name,deadline::text,stage,revision';
export async function cycles(c:Client,s:Scope){
  return (await c.query(`SELECT ${fields} FROM quality_cycles q WHERE ${match} ORDER BY deadline DESC,id`,keys(s))).rows;
}
export async function cycle(c:Client,s:Scope,id:string,lock:boolean){
  return (await c.query(`SELECT ${fields} FROM quality_cycles q WHERE ${match} AND id=$3 ${lock?'FOR UPDATE':'FOR SHARE'}`,[...keys(s),id])).rows[0];
}
export async function create(c:Client,s:Scope,v:{framework:string;name:string;deadline:string}){
  return (await c.query(`INSERT INTO quality_cycles(institution_id,campus_id,framework,name,deadline)
    VALUES($1,$2,$3,$4,$5) RETURNING id`,[...keys(s),v.framework,v.name,v.deadline])).rows[0].id as string;
}
export type Indicator={id:string;domain:string;name:string;target:number;weight:number;owner:string|null;responsible:string|null};
export type Review={id:string;indicator_id:string;score:number;notes:string;improvement:string|null;due:string|null;
  overdue:boolean;attached:boolean;linked:boolean;created_at:string};
export async function indicators(c:Client,s:Scope,id:string){
  return (await c.query(`SELECT q.id,q.domain,q.name,q.target,q.weight,q.owner,p.display_name AS responsible
    FROM quality_indicators q LEFT JOIN auth_profiles p ON p.institution_id=$1 AND p.id=q.owner AND p.is_active
    WHERE ${match} AND q.cycle_id=$3 ORDER BY q.domain,q.name`,[...keys(s),id])).rows as Indicator[];
}
export async function reviews(c:Client,s:Scope,id:string,latest=false){
  return (await c.query(`SELECT ${latest?'DISTINCT ON (q.indicator_id)':''} q.id,q.indicator_id,q.score,q.notes,q.improvement,q.due::text,
    q.due<(now() AT TIME ZONE 'Asia/Kolkata')::date AS overdue,q.created_at,
    q.encrypted IS NOT NULL OR q.managed_path IS NOT NULL OR q.evidence_id IS NOT NULL AS attached,q.evidence_id IS NOT NULL AS linked
    FROM quality_reviews q JOIN quality_indicators i ON i.id=q.indicator_id AND i.institution_id=$1
      AND i.campus_id IS NOT DISTINCT FROM $2 AND i.cycle_id=$3
    WHERE ${match} ORDER BY q.indicator_id,q.revision DESC`,[...keys(s),id])).rows as Review[];
}
export async function add(c:Client,s:Scope,id:string,v:{domain:string;name:string;target:number;weight:number;owner:string}){
  await c.query(`INSERT INTO quality_indicators(institution_id,campus_id,cycle_id,domain,name,target,weight,owner)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[...keys(s),id,v.domain,v.name,v.target,v.weight,v.owner]);
}
import {readEvidence,storeEvidence} from './managed-evidence.js';
export async function assess(c:Client,s:Scope,actor:string,v:{indicator:string;revision:number;score:number;notes:string;
  improvement?:string;due?:string;evidenceId?:string},attachment?:{mime:string;bytes:Buffer;key:string}){
  await c.query(`INSERT INTO quality_reviews(institution_id,campus_id,indicator_id,revision,actor,score,notes,improvement,due,
    evidence_id,mime,managed_path) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [...keys(s),v.indicator,v.revision+1,actor,v.score,v.notes,v.improvement,v.due,v.evidenceId,
      attachment?.mime,attachment?await storeEvidence(c,s,'quality_reviews',actor,attachment.bytes,attachment.key):null]);
}
export async function decisions(c:Client,s:Scope,id:string){
  return (await c.query(`SELECT stage,notes,created_at FROM quality_decisions q WHERE ${match} AND cycle_id=$3
    ORDER BY revision DESC`,[...keys(s),id])).rows;
}
export async function advance(c:Client,s:Scope,id:string,actor:string,stage:string,notes?:string){
  const row=(await c.query(`UPDATE quality_cycles q SET revision=revision+1,stage=$4 WHERE ${match} AND id=$3
    RETURNING revision`,[...keys(s),id,stage])).rows[0];
  if(notes)await c.query(`INSERT INTO quality_decisions(institution_id,campus_id,cycle_id,revision,stage,notes,actor)
    VALUES($1,$2,$3,$4,$5,$6,$7)`,[...keys(s),id,row.revision,stage,notes,actor]);
}
export async function evidence(c:Client,s:Scope,id?:string,query=''){
  return (await c.query(`SELECT q.id,g.title||' / rev '||q.revision AS name FROM governance_events q
    JOIN governance_items g ON g.id=q.item_id AND g.institution_id=$1 AND g.campus_id IS NOT DISTINCT FROM $2
    WHERE ${match} AND (q.encrypted IS NOT NULL OR q.managed_path IS NOT NULL) AND ($3::uuid IS NULL OR q.id=$3)
      AND strpos(lower(g.title),lower($4))>0 ORDER BY q.created_at DESC LIMIT 50`,[...keys(s),id,query])).rows;
}
export async function file(c:Client,s:Scope,id:string,key:string){
  return readEvidence(c,s,(await c.query(`SELECT evidence_id,managed_path,mime,pgp_sym_decrypt_bytea(encrypted,$4) AS bytes
    FROM quality_reviews q WHERE ${match} AND id=$3`,[...keys(s),id,key])).rows[0],key);
}
export async function audit(c:Client,s:Scope,a:TenantAccessProfile,id:string,action:string){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,'QUALITY_REVIEW','SUCCESS','ACCREDITATION',$4,now())`,
    [s.institutionId,a.accountId,a.profileId,JSON.stringify({id,action,campusId:s.campusId})]);
}
