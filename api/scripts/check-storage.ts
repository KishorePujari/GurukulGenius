import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {db} from '../src/db.js';
import {transaction} from '../src/repositories/onboarding.js';
import {lookup,policy,reserve,claim} from '../src/repositories/storage.js';
import {cleanupStorage} from '../src/repositories/storage-admin.js';
import {saveFile,prepare} from '../src/services/managed-files.js';
import {get,upload,download} from '../src/services/object-store.js';
import sharp from 'sharp';

assert(process.env.NODE_ENV==='test'&&process.env.RELEASE_FIXTURE&&process.env.FILE_STORAGE_BASE_PATH===process.env.RELEASE_FIXTURE+'/private');
const school=randomUUID(),other=randomUUID(),profile=randomUUID();
const image=await sharp({create:{width:900,height:700,channels:3,background:'#336699'}}).png().toBuffer();
try{
  await db.query('INSERT INTO institutions(id,name,code) VALUES($1,$3,$3),($2,$4,$4)',[school,other,'FILES1','FILES2']);
  const url='/uploads/student-photos/'+randomUUID()+'.png';
  const ref=await saveFile(school,profile,url,image);
  const encrypted=await readFile(process.env.FILE_STORAGE_BASE_PATH+'/private/'+school+'/'+ref.digest);
  assert.equal(encrypted.includes(await get(ref)),false);
  assert.equal((await sharp(await get(ref,true)).metadata()).width,96);
  assert.equal((await sharp(await get(ref)).metadata()).width,512);
  assert.equal(await lookup(other,url),undefined);
  await saveFile(school,profile,url.replace('student','staff'),image);
  assert.equal((await policy(db,school)).used,ref.bytes+ref.thumb_bytes);
  assert.equal((await policy(db,other)).used,0);
  await assert.rejects(prepare(url,Buffer.from('broken')),/Invalid/);
  await assert.rejects(prepare('/uploads/test.txt',Buffer.from('GG_TEST_REJECT')),/security/);
  await db.query('INSERT INTO storage_policies(institution_id,quota_mb,video) VALUES($1,1,false)',[school]);
  await assert.rejects(saveFile(school,profile,'/uploads/homework-attachments/test.txt',Buffer.alloc(1048576,65)),/limit/);
  await assert.rejects(saveFile(school,profile,'/uploads/homework-attachments/test.mp4',Buffer.from('0000000c6674797069736f6d','hex')),/disabled/);
  const id=randomUUID(),scope={school,profile,kind:'homework',record:randomUUID()};
  await transaction(c=>reserve(c,scope,ref,id));
  await assert.rejects(transaction(c=>claim(c,{...scope,profile:randomUUID()},id)));
  await transaction(c=>claim(c,scope,id));
  await assert.rejects(transaction(c=>claim(c,scope,id)));
  await db.query('DELETE FROM storage_tickets WHERE id=$1 AND institution_id=$2',[id,school]);
  await db.query("UPDATE storage_objects SET created_at=now()-interval '90 days' WHERE institution_id=$1",[school]);
  await cleanupStorage();
  assert(await lookup(school,url));
  await db.query('DELETE FROM storage_links WHERE institution_id=$1',[school]);
  await cleanupStorage();
  assert.equal((await policy(db,school)).used,0);
  await assert.rejects(get(ref),/ENOENT/);
  Object.assign(process.env,{FILE_STORAGE_ENDPOINT:'https://storage.invalid',FILE_STORAGE_BUCKET:'fixture',
    FILE_STORAGE_ACCESS_KEY:'fixture',FILE_STORAGE_SECRET_KEY:randomUUID()});
  const cloud={...ref,bucket:'fixture',provider:'R2'};
  const signed=new URL(await upload({...cloud,digest:'pending-'+id}));
  assert.match(signed.searchParams.get('X-Amz-SignedHeaders')!,/content-length;content-type/);
  assert.equal(new URL(await download(cloud)).searchParams.get('X-Amz-Expires'),'60');
  console.log('Storage isolation, encryption, thumbnails, deduplication, scanner rejection, quotas, ticket scope, cleanup and URL signing passed.');
}finally{
  try{await db.query('DELETE FROM institutions WHERE id IN ($1,$2)',[school,other]);}
  finally{await db.end();}
}
