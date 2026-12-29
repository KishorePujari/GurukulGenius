import {createHash,randomUUID} from 'node:crypto';
import type {Client} from './people-import.js';
import {register} from './storage.js';
import {destination,get,put} from '../services/object-store.js';
import {scan} from '../services/managed-files.js';
import {SetupConflict} from './onboarding.js';

type Scope={institutionId:string;campusId?:string|null};
type Kind='book_documents'|'governance_events'|'quality_reviews';

// Keep domain encryption even with a remote bucket. Never expose these links via /files/read.
export async function storeEvidence(c:Client,s:Scope,kind:Kind,actor:string,bytes:Buffer,key?:string){
  if(key)await scan(bytes);
  const sealed:Buffer=key?(await c.query('SELECT pgp_sym_encrypt_bytea($1,$2) AS data',[bytes,key])).rows[0].data:bytes;
  const path='/protected/'+kind+'/'+randomUUID();
  const ref={...destination(),institution_id:s.institutionId,mime:'application/octet-stream',
    bytes:sealed.length,thumb_bytes:0,digest:createHash('sha256').update(sealed).digest('hex')};
  await register(c,ref,path,actor,bytes.length,s.campusId??null,()=>put(ref,sealed));
  if(!(await get(ref)).equals(sealed))throw new SetupConflict('Document storage verification failed.');
  return path;
}

export async function readEvidence(c:Client,s:Scope,row:any,key:string){
  if(!row?.managed_path)return row;
  const ref=(await c.query(`SELECT o.* FROM storage_objects o JOIN storage_links l USING(institution_id,digest)
    WHERE institution_id=$1 AND l.campus_id IS NOT DISTINCT FROM $2 AND l.path=$3 AND l.detached_at IS NULL`,
    [s.institutionId,s.campusId??null,row.managed_path])).rows[0];
  if(!ref)throw new SetupConflict('Document unavailable.');
  const sealed=await get(ref);
  if(createHash('sha256').update(sealed).digest('hex')!==ref.digest)throw new SetupConflict('Document verification failed.');
  row.bytes=(await c.query('SELECT pgp_sym_decrypt_bytea($1,$2) AS data',[sealed,key])).rows[0].data;
  delete row.managed_path;
  return row;
}

export async function archiveOne(c:Client,school:string,kind:Kind){
  const bill=kind==='book_documents',id=bill?'bill_id':'id';
  const row=(await c.query(`SELECT ${id} AS id,campus_id,encrypted,${bill?'creator':'actor'} AS actor
    FROM ${kind} WHERE institution_id=$1 AND encrypted IS NOT NULL ORDER BY ${id} LIMIT 1 FOR UPDATE SKIP LOCKED`,[school])).rows[0];
  if(!row)return false;
  const path=await storeEvidence(c,{institutionId:school,campusId:row.campus_id},kind,row.actor,row.encrypted);
  await c.query(`UPDATE ${kind} SET managed_path=$4,encrypted=NULL
    WHERE institution_id=$1 AND campus_id IS NOT DISTINCT FROM $2 AND ${id}=$3`,[school,row.campus_id,row.id,path]);
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,'EVIDENCE_ARCHIVE','SUCCESS','FILES',$2,now())`,[school,JSON.stringify({kind,id:row.id,campusId:row.campus_id})]);
  return true;
}
