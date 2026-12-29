import {db} from '../db.js';
import {transaction,SetupConflict} from './onboarding.js';
import {policy} from './storage.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';
import {drop} from '../services/object-store.js';
import {z} from 'zod';

const request=z.object({institutionId:z.string().uuid(),settings:z.object({
  version:z.number().int().nonnegative(),quota:z.number().int().min(1).max(10000000).nullable(),
  warning:z.number().int().min(1).max(100),retention:z.number().int().min(1).max(3650),
  upload:z.number().int().min(1).max(12),video:z.boolean()
}).strict().optional()}).strict();

export async function usage(actor:TenantAccessProfile,body:unknown){
  const {institutionId:id,settings:d}=request.parse(body);
  return transaction(async c=>{
    if(!(await c.query('SELECT FROM institutions WHERE id=$1',[id])).rowCount)throw new SetupConflict('Institution unavailable.');
    if(d){
      const old=await policy(c,id,true);
      if((old.version??0)!==d.version)throw new SetupConflict('Settings changed. Reopen storage.');
      if(d.quota&&old.used>d.quota*1048576)throw new SetupConflict('Choose a quota above current usage.');
      await c.query(`INSERT INTO storage_policies(institution_id,quota_mb,warning_percent,retention_days,upload_mb,video,version)
        VALUES($1,$2,$3,$4,$5,$6,1) ON CONFLICT(institution_id) DO UPDATE SET quota_mb=$2,warning_percent=$3,
        retention_days=$4,upload_mb=$5,video=$6,version=storage_policies.version+1`,[id,d.quota,d.warning,d.retention,d.upload,d.video]);
      await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
        VALUES($1,$2,$3,'STORAGE_POLICY','SUCCESS','FILES',$4,now())`,[id,actor.accountId,actor.profileId,JSON.stringify(d)]);
    }
    const p=await policy(c,id);
    const groups=(await c.query(`SELECT kind,sum(files)::int AS files,count(*)::int AS copies,
      sum(original)::float8 AS original,sum(o.bytes+o.thumb_bytes)::float8 AS size
      FROM (SELECT institution_id,kind,digest,count(*) AS files,sum(original_bytes) AS original
        FROM storage_links WHERE institution_id=$1 AND detached_at IS NULL GROUP BY institution_id,kind,digest) links
      JOIN storage_objects o USING(institution_id,digest) GROUP BY kind ORDER BY kind`,[id])).rows;
    const objects=(await c.query(`SELECT provider,count(*)::int AS copies,sum(bytes+thumb_bytes)::float8 AS size
      FROM storage_objects WHERE institution_id=$1 GROUP BY provider`,[id])).rows;
    const rate=Number(process.env.FILE_COST_PER_GB_MONTH);
    return {used:p.used,groups,objects,estimate:Number.isFinite(rate)&&rate>=0?rate*p.used/1e9:null,
      settings:{version:p.version??0,quota:p.quota_mb,warning:p.warning_percent??80,retention:p.retention_days??30,
        upload:p.upload_mb??12,video:p.video??true}};
  });
}

// Do not delete records, legal originals or files referenced by any managed path.
export async function cleanupStorage(){
  const tickets=await db.query(`SELECT institution_id,id FROM storage_tickets WHERE expires<now()-interval '5 minutes' ORDER BY expires LIMIT 100`);
  for(const t of tickets.rows)await transaction(async c=>{
    const expired=await c.query(`DELETE FROM storage_tickets WHERE institution_id=$1 AND id=$2 AND expires<now()-interval '5 minutes' RETURNING *`,
      [t.institution_id,t.id]);
    if(expired.rowCount){
      const row=expired.rows[0];
      if(row.staging_provider){
        const {chunk,chunkSize}=await import('../services/object-store.js');
        for(let i=0;i<Math.ceil(row.bytes/chunkSize);i++)await drop(chunk(row,i));
      }else await drop({...row,provider:'S3',digest:'pending-'+t.id});
    }
  });
  const orphaned=await db.query(`SELECT o.institution_id,o.digest FROM storage_objects o LEFT JOIN storage_policies p USING(institution_id)
    WHERE o.created_at<now()-make_interval(days=>coalesce(p.retention_days,30))
      AND NOT EXISTS(SELECT FROM storage_links l WHERE l.institution_id=o.institution_id AND l.digest=o.digest) LIMIT 100`);
  for(const row of orphaned.rows)await transaction(async c=>{
    await policy(c,row.institution_id,true);
    const old=(await c.query(`DELETE FROM storage_objects o WHERE institution_id=$1 AND digest=$2
      AND NOT EXISTS(SELECT FROM storage_links WHERE institution_id=$1 AND digest=$2)
      AND created_at<now()-make_interval(days=>coalesce((SELECT retention_days FROM storage_policies WHERE institution_id=$1),30)) RETURNING *`,
      [row.institution_id,row.digest])).rows[0];
    if(!old)return;
    await drop(old);
    if(old.thumb_bytes)await drop(old,true);
  });
}
