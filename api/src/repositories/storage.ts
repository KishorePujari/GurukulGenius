import {db} from '../db.js';
import type {Client} from './people-import.js';
import type {ObjectRef} from '../services/object-store.js';
import {SetupConflict} from './onboarding.js';

export async function lookup(school:string,path:string):Promise<ObjectRef|undefined>{
  return (await db.query(`SELECT o.*,l.photo_version FROM storage_links l JOIN storage_objects o USING(institution_id,digest)
    WHERE l.institution_id=$1 AND l.path=$2`,[school,path])).rows[0];
}
export async function policy(c:Client,id:string,lock=false){
  if(lock)await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,316))',[id]);
  return (await c.query(`SELECT p.quota_mb,p.warning_percent,p.retention_days,p.upload_mb,p.video,p.version,
    (SELECT coalesce(sum(bytes+thumb_bytes),0)::float8 FROM storage_objects WHERE institution_id=$1) used
    FROM (SELECT $1::uuid institution_id) i LEFT JOIN storage_policies p USING(institution_id)`,[id])).rows[0];
}
export async function register(c:Client,ref:ObjectRef,path:string,actor:string,original:number,campus:string|null,save:()=>Promise<void>){
  const id=ref.institution_id,p=await policy(c,id,true);
  checkLimit(p,original,ref.mime);
  const inserted=await c.query(`INSERT INTO storage_objects(institution_id,digest,provider,bucket,bytes,thumb_bytes,mime)
    VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,[id,ref.digest,ref.provider,ref.bucket,ref.bytes,ref.thumb_bytes,ref.mime]);
  if(inserted.rowCount){
    checkQuota(p,ref.bytes+ref.thumb_bytes);
    await save();
  }
  await c.query(`INSERT INTO storage_links(institution_id,path,digest,kind,created_by,original_bytes,campus_id)
    VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (institution_id,path) DO UPDATE SET
    digest=excluded.digest,created_by=excluded.created_by,created_at=now(),original_bytes=excluded.original_bytes,
    campus_id=excluded.campus_id,detached_at=null`,[id,path,ref.digest,path.split('/')[2],actor,original,campus]);
}
export function checkLimit(p:any,n:number,mime:string){
  if(!n||n>(p.upload_mb??12)*1048576)throw new SetupConflict('File exceeds the school upload limit.');
  if(p.video===false&&mime.startsWith('video/'))throw new SetupConflict('Video uploads are disabled for this school.');
}
export function checkQuota(p:any,n:number){
  if(p.quota_mb!=null&&p.used+n>p.quota_mb*1048576)throw new SetupConflict('School storage limit reached.');
}
export type Scope={school:string;profile:string;kind:string;record:string};
export async function reserve(c:Client,s:Scope,ref:ObjectRef,id:string){
  const p=await policy(c,s.school,true);
  checkLimit(p,ref.bytes,ref.mime);
  const pending=(await c.query(`SELECT count(*) FILTER(WHERE profile_id=$2)::int AS total,coalesce(sum(bytes),0)::int AS bytes
    FROM storage_tickets WHERE institution_id=$1 AND expires>now() AND attachment_id IS NULL`,[s.school,s.profile])).rows[0];
  if(pending.total>=8)throw new SetupConflict('Finish pending uploads or try again later.');
  checkQuota(p,pending.bytes+ref.bytes);
  await c.query(`INSERT INTO storage_tickets(id,institution_id,profile_id,kind,record_id,bytes,mime,bucket)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[id,s.school,s.profile,s.kind,s.record,ref.bytes,ref.mime,ref.bucket]);
}
export async function claim(c:Client,s:Scope,id:string){
  const ticket=(await c.query(`UPDATE storage_tickets SET expires=now() WHERE institution_id=$1 AND profile_id=$2
    AND kind=$3 AND record_id=$4 AND id=$5 AND expires>now() AND source_hash IS NULL RETURNING *`,[s.school,s.profile,s.kind,s.record,id])).rows[0];
  if(!ticket)throw new SetupConflict('Upload expired. Choose the file again.');
  return ticket;
}

export async function resume(c:Client,s:Scope,hash:string,size:number,mime:string){
  await policy(c,s.school,true);
  return (await c.query(`SELECT id,received,attachment_id FROM storage_tickets WHERE institution_id=$1
    AND profile_id=$2 AND kind=$3 AND record_id=$4 AND source_hash=$5 AND bytes=$6 AND mime=$7
    AND expires>now() ORDER BY expires DESC LIMIT 1`,[s.school,s.profile,s.kind,s.record,hash,size,mime])).rows[0];
}
export async function stage(c:Client,s:Scope,id:string,hash:string,provider:string){
  await c.query(`UPDATE storage_tickets SET source_hash=$3,staging_provider=$4 WHERE institution_id=$1 AND id=$2`,
    [s.school,id,hash,provider]);
}
export async function activeTransfer(c:Client,s:Scope,id:string){
  const row=(await c.query(`SELECT * FROM storage_tickets WHERE institution_id=$1 AND profile_id=$2
    AND kind=$3 AND record_id=$4 AND id=$5 AND source_hash IS NOT NULL AND expires>now() FOR UPDATE`,
    [s.school,s.profile,s.kind,s.record,id])).rows[0];
  if(!row)throw new SetupConflict('Upload expired. Choose the file again.');
  return row;
}
export async function advance(c:Client,s:Scope,id:string,received:number){
  await c.query(`UPDATE storage_tickets SET received=$3,expires=now()+interval '10 minutes'
    WHERE institution_id=$1 AND id=$2`,[s.school,id,received]);
}
export async function finishTransfer(c:Client,s:Scope,id:string,attachment:string){
  await c.query(`UPDATE storage_tickets SET attachment_id=$3 WHERE institution_id=$1 AND id=$2 AND source_hash IS NOT NULL`,
    [s.school,id,attachment]);
}
