import {db} from '../db.js';
import {transaction,SetupConflict} from './onboarding.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';

export type Revision={version:number;policy:string;signature:string;reason:string};
export async function stop(actor:TenantAccessProfile,version:number,reason:string){
  await transaction(async c=>{
    await c.query('LOCK TABLE compatibility_revisions IN SHARE ROW EXCLUSIVE MODE');
    const result=await c.query(`INSERT INTO compatibility_stops(version)
      SELECT version FROM compatibility_revisions WHERE version=$1 AND reason LIKE 'Staged: %'
      AND version=(SELECT max(version) FROM compatibility_revisions) ON CONFLICT DO NOTHING`,[version]);
    if(!result.rowCount)throw new SetupConflict('Plan stopped or changed. Reload first.');
    await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,module_code,payload_json)
      VALUES($1,$2,$3,'COMPATIBILITY_STOPPED','PLATFORM_SETTINGS',$4)`,
      [actor.tenantId,actor.accountId,actor.profileId,JSON.stringify({version,reason})]);
  });
}
export async function stopped(version:number){
  return !!(await db.query('SELECT 1 FROM compatibility_stops WHERE version=$1',[version])).rowCount;
}
export async function revision(version?:number):Promise<(Revision & {published_at:string;exclusions:unknown})|undefined>{
  // Preserve microseconds when comparing reports on either side of publication.
  const out=await db.query(`SELECT r.version,policy,signature,reason,published_at::text,
    CASE WHEN s.version IS NULL THEN c.exclusions ELSE
      (SELECT jsonb_agg(item-'recovery') FROM jsonb_array_elements(c.exclusions) item) END exclusions
    FROM compatibility_revisions r LEFT JOIN compatibility_checks c ON c.version=r.version
    LEFT JOIN compatibility_stops s ON s.version=r.version
    WHERE ($1::int IS NULL OR r.version=$1) ORDER BY r.version DESC LIMIT 1`,[version??null]);
  return out.rows[0];
}
export async function options(){
  const schools=await db.query('SELECT id,name FROM institutions WHERE is_active ORDER BY name,id');
  const history=await db.query('SELECT version,reason,published_at FROM compatibility_revisions ORDER BY version DESC LIMIT 20');
  return {schools:schools.rows,history:history.rows};
}
export async function append(actor:TenantAccessProfile,row:Revision,schools:string[]){
  await transaction(async c=>{
    await c.query('LOCK TABLE compatibility_revisions IN SHARE ROW EXCLUSIVE MODE');
    const latest=await c.query('SELECT max(version) AS version FROM compatibility_revisions');
    if(Number(latest.rows[0].version)+1!==row.version)throw new SetupConflict('Policy changed. Reload before publishing.');
    if(schools.length && (await c.query('SELECT id FROM institutions WHERE is_active AND id=ANY($1::uuid[])',[schools])).rowCount!==schools.length)
      throw new SetupConflict('A selected institution is not active.');
    await c.query('INSERT INTO compatibility_revisions(version,policy,signature,reason) VALUES($1,$2,$3,$4)',
      [row.version,row.policy,row.signature,row.reason]);
    await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,module_code,payload_json)
      VALUES($1,$2,$3,'COMPATIBILITY_PUBLISHED','PLATFORM_SETTINGS',$4)`,
      [actor.tenantId,actor.accountId,actor.profileId,JSON.stringify({version:row.version,reason:row.reason,schools})]);
  });
}
