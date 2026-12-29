import {S3Client,PutObjectCommand,GetObjectCommand,DeleteObjectCommand} from '@aws-sdk/client-s3';
import {getSignedUrl} from '@aws-sdk/s3-request-presigner';
import {createCipheriv,createDecipheriv,randomBytes,hkdfSync} from 'node:crypto';
import {mkdir,readFile,writeFile,rename,rm} from 'node:fs/promises';
import path from 'node:path';
import {env} from '../config.js';
import {SetupConflict} from '../repositories/onboarding.js';

export type ObjectRef={institution_id:string;digest:string;provider:string;bucket:string;bytes:number;thumb_bytes:number;mime:string;photo_version?:string};
export function destination(){
  const provider=process.env.FILE_STORAGE_PROVIDER||'LOCAL_FS';
  if(!['LOCAL_FS','S3','R2'].includes(provider))throw Error('Storage configuration invalid');
  const bucket=provider==='LOCAL_FS'?'':process.env.FILE_STORAGE_BUCKET||'';
  if(provider!=='LOCAL_FS'&&!bucket)throw Error('Private bucket required');
  return {provider,bucket};
}
let client:S3Client|undefined;
function remote(bucket:string){
  const endpoint=process.env.FILE_STORAGE_ENDPOINT||'';
  if(!bucket||bucket!==process.env.FILE_STORAGE_BUCKET||!endpoint.startsWith('https://')||
    !process.env.FILE_STORAGE_ACCESS_KEY||!process.env.FILE_STORAGE_SECRET_KEY)throw Error('Private storage unavailable');
  return client??=new S3Client({endpoint,region:process.env.FILE_STORAGE_REGION||'auto',forcePathStyle:true,
    requestChecksumCalculation:'WHEN_REQUIRED',credentials:{accessKeyId:process.env.FILE_STORAGE_ACCESS_KEY,secretAccessKey:process.env.FILE_STORAGE_SECRET_KEY}});
}
function object(ref:ObjectRef,small=false){
  if(!/^[a-f0-9-]{36}$/.test(ref.institution_id)||!/^([a-f0-9]{64}|pending-[a-f0-9-]{36}(-[0-9]{1,2})?)$/.test(ref.digest))throw Error('Invalid storage key');
  return {Bucket:ref.bucket,Key:'private/'+ref.institution_id+'/'+ref.digest+(small?'.thumb':'')};
}
const local=(key:string)=>path.resolve(process.env.FILE_STORAGE_BASE_PATH||'uploads/.managed',key);
function secret(school:string){
  const key=process.env.FILE_STORAGE_ENCRYPTION_KEY||env.STUDENT_PII_SECRET;
  if(!key||key.length<32)throw new SetupConflict('File protection not configured.');
  return Buffer.from(hkdfSync('sha256',key,school,'gg-private-file-v1',32));
}
import {promisify} from 'node:util';
import {deflateRaw,inflateRaw} from 'node:zlib';
const compress=promisify(deflateRaw),expand=promisify(inflateRaw);
export async function put(ref:ObjectRef,body:Buffer,small=false){
  const obj=object(ref,small);
  if(ref.provider!=='LOCAL_FS'){
    await remote(ref.bucket).send(new PutObjectCommand({...obj,Body:body,ContentType:small?'image/jpeg':ref.mime,
      CacheControl:'private, no-store',ContentDisposition:'attachment'}));return;
  }
  const filename=local(obj.Key),iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',secret(ref.institution_id),iv);
  cipher.setAAD(Buffer.from(obj.Key));
  // Keep signed documents byte-identical on retrieval. Quotas use logical bytes.
  if(!small&&ref.mime==='application/pdf'&&body.length===ref.bytes&&body.length>=65536){
    const packed=await compress(body,{level:3});
    if(packed.length<body.length*0.95)body=packed;
  }
  const bytes=Buffer.concat([iv,cipher.update(body),cipher.final(),cipher.getAuthTag()]);
  await mkdir(path.dirname(filename),{recursive:true,mode:0o700});
  const temp=filename+'.'+iv.toString('hex');
  try{await writeFile(temp,bytes,{mode:0o600,flag:'wx'});await rename(temp,filename);}
  finally{await rm(temp,{force:true});}
}
export async function get(ref:ObjectRef,small=false){
  const obj=object(ref,small),size=small?ref.thumb_bytes:ref.bytes;
  if(ref.provider!=='LOCAL_FS'){
    const res=await remote(ref.bucket).send(new GetObjectCommand(obj));
    if(res.ContentLength!==size||!res.Body){if(res.Body&&'destroy' in res.Body)res.Body.destroy();throw new SetupConflict('Unexpected attachment size.');}
    return Buffer.from(await res.Body.transformToByteArray());
  }
  const b=await readFile(local(obj.Key));
  const cipher=createDecipheriv('aes-256-gcm',secret(ref.institution_id),b.subarray(0,12));
  cipher.setAAD(Buffer.from(obj.Key));cipher.setAuthTag(b.subarray(-16));
  const raw=Buffer.concat([cipher.update(b.subarray(12,-16)),cipher.final()]);
  if(!small&&ref.mime==='application/pdf'&&raw.length<size){
    const bytes=await expand(raw,{maxOutputLength:Number(size)});
    if(bytes.length!==Number(size))throw new SetupConflict('Unexpected attachment size.');
    return bytes;
  }
  return raw;
}
export async function drop(ref:ObjectRef,small=false){
  const obj=object(ref,small);
  if(ref.provider==='LOCAL_FS')await rm(local(obj.Key),{force:true});
  else await remote(ref.bucket).send(new DeleteObjectCommand(obj));
}
export const chunkSize=384*1024;
export function chunk(ticket:any,index:number):ObjectRef{
  return {...ticket,provider:ticket.staging_provider,digest:'pending-'+ticket.id+'-'+index,
    bytes:Math.min(chunkSize,ticket.bytes-index*chunkSize),thumb_bytes:0};
}
export function download(ref:ObjectRef,small=false){
  return getSignedUrl(remote(ref.bucket),new GetObjectCommand(object(ref,small)),{expiresIn:60});
}
export function upload(ref:ObjectRef){
  return getSignedUrl(remote(ref.bucket),new PutObjectCommand({...object(ref),ContentLength:ref.bytes,ContentType:ref.mime}),
    {expiresIn:180,signableHeaders:new Set(['content-length','content-type'])});
}
