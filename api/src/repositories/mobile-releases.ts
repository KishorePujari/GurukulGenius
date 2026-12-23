import {db} from '../db.js';
import {transaction,SetupConflict} from './onboarding.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';
import type {Release} from '../services/mobile-releases.js';

const fields=`version,platform,app_id AS "appId",institution_id AS "institutionId",
  minimum,latest,percent,store_id AS "storeId",enabled,reason,published_at AS "publishedAt"`;

export async function policies(platform:string,appId:string,school:string):Promise<Release[]>{
  return (await db.query(`SELECT DISTINCT ON (institution_id) ${fields} FROM mobile_release_policies
    WHERE platform=$1 AND app_id=$2 AND (institution_id IS NULL OR institution_id=$3)
    ORDER BY institution_id,version DESC`,[platform,appId,school])).rows;
}

export async function registry(){
  const rows=await db.query(`SELECT DISTINCT ON (platform,app_id,institution_id) ${fields}
    FROM mobile_release_policies ORDER BY platform,app_id,institution_id,version DESC`);
  const history=await db.query(`SELECT ${fields} FROM mobile_release_policies ORDER BY version DESC LIMIT 20`);
  const schools=await db.query('SELECT id,name FROM institutions WHERE is_active ORDER BY name,id');
  return {policies:rows.rows,history:history.rows,schools:schools.rows};
}

export async function publish(actor:TenantAccessProfile,r:Release){
  await transaction(async c=>{
    await c.query('LOCK TABLE mobile_release_policies IN SHARE ROW EXCLUSIVE MODE');
    const current=await c.query(`SELECT version FROM mobile_release_policies
      WHERE platform=$1 AND app_id=$2 AND institution_id IS NOT DISTINCT FROM $3::uuid
      ORDER BY version DESC LIMIT 1`,[r.platform,r.appId,r.institutionId]);
    if((current.rows[0]?.version??0)!==r.version)throw new SetupConflict('Policy changed. Reload before saving.');
    if(r.institutionId&&!(await c.query('SELECT 1 FROM institutions WHERE id=$1 AND is_active',[r.institutionId])).rowCount)
      throw new SetupConflict('School is not active.');
    const result=await c.query(`INSERT INTO mobile_release_policies
      (platform,app_id,institution_id,minimum,latest,percent,store_id,enabled,reason)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING version`,
      [r.platform,r.appId,r.institutionId,r.minimum,r.latest,r.percent,r.storeId,r.enabled,r.reason]);
    await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,module_code,payload_json)
      VALUES($1,$2,$3,'MOBILE_RELEASE_PUBLISHED','PLATFORM_SETTINGS',$4)`,
      [r.institutionId,actor.accountId,actor.profileId,JSON.stringify({...r,published:result.rows[0].version})]);
  });
}
