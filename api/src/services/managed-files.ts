import sharp from 'sharp';
import {createHash,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {z} from 'zod';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import type {Client} from '../repositories/people-import.js';
import * as repo from '../repositories/storage.js';
import * as store from './object-store.js';
import {mediaSignature} from './offline-media.js';

function reject():never{throw new SetupConflict('Invalid or unsupported file.');}
export async function scan(bytes:Buffer){
  const executable=process.env.FILE_SCANNER;
  if(!executable){
    if(['production','staging'].includes(process.env.DEPLOY_ENV||process.env.NODE_ENV||''))throw new SetupConflict('File checks are temporarily unavailable.');
    return;
  }
  await new Promise<void>((resolve,reject)=>{
    const child=spawn(executable,['--no-summary','-'],{stdio:['pipe','ignore','ignore'],timeout:20000});
    const fail=()=>reject(new SetupConflict('The file did not pass security checks.'));
    child.once('error',fail);child.stdin.on('error',fail);
    child.once('close',code=>code===0?resolve():fail());child.stdin.end(bytes);
  });
}
export async function prepare(path:string,body:Buffer){
  if(!body.length||body.length>12582912)reject();
  const ext=path.split('.').pop()!;
  const pictures:Record<string,string>={png:'png',jpg:'jpeg',jpeg:'jpeg',webp:'webp',gif:'gif'};
  const mime:Record<string,string>={pdf:'application/pdf',mp3:'audio/mpeg',mp4:'video/mp4',txt:'text/plain',
    doc:'application/msword',xls:'application/vnd.ms-excel',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',heic:'image/heic'};
  await scan(body);
  if(Object.hasOwn(pictures,ext)){
    const image=sharp(body,{limitInputPixels:25000000,failOn:'error'});
    const meta=await image.metadata().catch(reject);
    if(meta.format!==pictures[ext]||(meta.pages||1)>100)reject();
    const photo=path.includes('-photos/');
    const thumb=photo?await image.clone().rotate().resize(96,96,{fit:'cover'}).jpeg({quality:78}).toBuffer().catch(reject):undefined;
    const lesson=path.includes('-attachments/');
    if(photo||lesson&&ext!=='gif'&&!meta.hasAlpha&&!meta.pages){
      const max=photo?512:1920;
      const smaller=await image.rotate().resize(max,max,{fit:'inside',withoutEnlargement:true})
        .toFormat(pictures[ext] as 'jpeg',{quality:photo?82:88}).toBuffer().catch(reject);
      if(photo||smaller.length<body.length)body=smaller;
    }
    return {body,thumb,mime:'image/'+pictures[ext]};
  }
  if(ext==='txt'){if(body.includes(0))reject();}
  else if(ext==='doc'||ext==='xls'){if(body.toString('hex',0,8)!=='d0cf11e0a1b11ae1')reject();}
  else if(ext==='docx'||ext==='xlsx'){
    if(body.toString('hex',0,4)!=='504b0304'||!body.includes('[Content_Types].xml')||!body.includes(ext==='docx'?'word/document.xml':'xl/workbook.xml'))reject();
  }else if(ext==='heic'){if(!/^ftyp(heic|heix|mif1)/.test(body.toString('ascii',4,12)))reject();}
  else if(!mediaSignature(mime[ext],body,12582912))reject();
  return {body,mime:mime[ext],thumb:undefined};
}
export function storageMessage(e:unknown){return e instanceof SetupConflict?e.message:'Unable to store this file. Please retry.';}
export async function saveFile(school:string,actor:string,path:string,bytes:Buffer,c?:Client,campus:string|null=null){
  try{
    const {body,thumb,mime}=await prepare(path,bytes);
    const ref={institution_id:school,...store.destination(),mime,bytes:body.length,thumb_bytes:thumb?.length||0,
      digest:createHash('sha256').update(thumb?'photo:':'file:').update(mime).update(body).digest('hex')};
    const run=(client:Client)=>repo.register(client,ref,path,actor,bytes.length,campus,async()=>{
      await store.put(ref,body);
      if(thumb)await store.put(ref,thumb,true);
    });
    if(c)await run(c);else await transaction(run);
    return ref;
  }catch(e){throw new SetupConflict(storageMessage(e));}
}
export const transferFields={ticket:z.string().uuid().optional(),begin:z.number().int().positive().max(12582912).optional(),
  sourceHash:z.string().regex(/^[a-f0-9]{64}$/).optional(),
  part:z.object({offset:z.number().int().nonnegative(),data:z.string().min(4).max(524288).base64()}).strict().optional()};
export type Transfer=z.infer<z.ZodObject<typeof transferFields>>&{mimeType?:string};
export {finishTransfer} from '../repositories/storage.js';
export async function beginUpload(s:repo.Scope,input:Transfer,c?:Client){
  if(input.sourceHash&&c){
    const mime=input.mimeType||'';
    if(!input.begin||!mime)reject();
    const old=await repo.resume(c,s,input.sourceHash,input.begin,mime);
    if(old)return {ok:true as const,resume:true,ticket:old.id,offset:old.received,attachmentId:old.attachment_id};
    const dest=store.destination(),id=randomUUID();
    await repo.reserve(c,s,{...dest,digest:'pending-'+id,institution_id:s.school,bytes:input.begin,thumb_bytes:0,mime},id);
    await repo.stage(c,s,id,input.sourceHash,dest.provider);
    return {ok:true as const,resume:true,ticket:id,offset:0};
  }
  if(input.part&&c&&input.ticket){
    const row=await repo.activeTransfer(c,s,input.ticket);
    if(row.attachment_id||row.received!==input.part.offset||row.received>=row.bytes)reject();
    const bytes=Buffer.from(input.part.data,'base64'),ref=store.chunk(row,row.received/store.chunkSize);
    if(bytes.length!==ref.bytes)reject();
    await store.put(ref,bytes);
    const offset=row.received+bytes.length;
    await repo.advance(c,s,input.ticket,offset);
    return {ok:true as const,resume:true,ticket:input.ticket,offset};
  }
  if(input.part||!input.begin)reject();
  const dest=store.destination();
  if(dest.provider==='LOCAL_FS'||process.env.FILE_DIRECT_UPLOAD!=='true')return {ok:true as const,direct:false};
  const id=randomUUID(),ref={...dest,digest:'pending-'+id,institution_id:s.school,bytes:input.begin!,thumb_bytes:0,mime:input.mimeType||''};
  if(!/^[a-z]+\/[a-z0-9.+-]+$/i.test(ref.mime))reject();
  const url=await store.upload(ref);
  if(!url.includes('content-length'))throw new SetupConflict('Secure upload unavailable.');
  const run=(client:Client)=>repo.reserve(client,s,ref,id);
  if(c)await run(c);else await transaction(run);
  return {ok:true as const,direct:true,url,ticket:id};
}
export async function uploaded(s:repo.Scope,ticket:string,c:Client,hash?:string){
  if(hash){
    const row=await repo.activeTransfer(c,s,ticket);
    if(row.attachment_id||row.source_hash!==hash||row.received!==row.bytes)reject();
    const chunks:Buffer[]=[];
    for(let i=0;i<Math.ceil(row.bytes/store.chunkSize);i++)chunks.push(await store.get(store.chunk(row,i)));
    const buffer=Buffer.concat(chunks);
    if(buffer.length!==row.bytes||createHash('sha256').update(buffer).digest('hex')!==hash)reject();
    return {buffer,mimeType:String(row.mime)};
  }
  const row=await repo.claim(c,s,ticket);
  const body=await store.get({...row,digest:'pending-'+ticket,provider:'S3'});
  return {buffer:body,mimeType:String(row.mime)};
}
export async function attachment(scope:repo.Scope,client:Client,actor:string,campus:string|null,
  input:Transfer & {fileUrl?:string;fileKey?:string;fileName:string;fileDataUrl?:string},
  extension:(mime:string)=>string,parse:(s:string)=>{buffer:Buffer;mimeType:string}|null){
  const url=input.fileUrl||input.fileKey;
  if(url){
    if(!/^https:\/\//i.test(url)||input.ticket||input.fileDataUrl)throw new SetupConflict('Use a secure external link.');
    return {fileUrl:url,fileKey:input.fileKey||url,fileName:input.fileName,fileSizeBytes:null,mimeType:input.mimeType,storageProvider:'URL'};
  }
  const file=input.ticket?await uploaded(scope,input.ticket,client,input.sourceHash):parse(input.fileDataUrl||'');
  if(!file)reject();
  const ext=extension(file.mimeType);
  if(scope.kind==='notice'&&!['jpg','png','webp','gif','pdf','mp3','mp4'].includes(ext))reject();
  const path='/uploads/'+scope.kind+'-attachments/'+scope.record+'-'+Date.now()+randomUUID().replace(/\D/g,'').slice(0,10)+'.'+ext;
  const saved=await saveFile(scope.school,actor,path,file.buffer,client,campus);
  return {fileUrl:path,fileKey:path,fileName:input.fileName,fileSizeBytes:saved.bytes,mimeType:saved.mime,storageProvider:saved.provider};
}
