import {z} from 'zod';
import QRCode from 'qrcode';
import {SetupConflict} from '../repositories/onboarding.js';
import type {Client} from '../repositories/people-import.js';
import type {TenantAccessProfile as Actor} from './tenant-access-service.js';
import * as reg from '../repositories/enrollment.js';
import * as repo from '../repositories/student-documents.js';

export const documentActions=['documentSettings','documentRoster','documentBatch','documentRead','documentRevoke','documentVerify'] as const;
const uuid=z.string().uuid().toLowerCase();
const bulk=z.enum(['ID Card','Bonafide','Study']);
export const kindSchema=z.object({kind:bulk.or(z.literal('Transfer'))});
const settings=z.object({cards:z.boolean(),bonafide:z.boolean(),transfer:z.boolean(),signer:z.string().trim().min(1).max(65)});
const fail=(msg:string):never=>{throw new SetupConflict(msg);};
type Scope=reg.Scope;
export type Kind=z.infer<typeof kindSchema>['kind'];

export async function generate(c:Client,s:Scope,a:Actor,id:string,kind:Kind,config:repo.Settings,
  options:{exit?:object;section?:string;reuse?:boolean}={}){
  const old=await reg.student(c,s,id);
  if(!old||options.section&&old.section!==options.section)fail('Student placement changed. Reload the roster.');
  if(kind==='Transfer'&&old.active||!old.active&&(!options.exit||!['Transfer','Study'].includes(kind)))
    fail('Check student exit status for this document.');
  if(kind==='ID Card'&&(!old.enrollment||!(old.section||old.offering)||!old.expiry))fail('An active academic placement is required.');
  const snapshot=old.active?{school:old.school,campus:old.campus,name:old.name,admission:old.admission,
    course:old.course,label:old.label,term:old.term,section:old.section,roll:old.roll,
    ...(!old.section&&old.offering?{offering:old.offering}:{}),
    ...(kind==='ID Card'?{expiry:old.expiry,enrollment:old.enrollment}:{})}:options.exit;
  const details={...snapshot,signer:config.signer};
  const existing=await repo.matching(c,s,id,kind,details);
  if(existing&&kind==='Transfer'&&!options.reuse)fail('Transfer certificate already issued. Reprint it from history.');
  if(existing&&(options.reuse||kind==='ID Card'))return existing;
  const reference=await repo.record(c,s,id,a.profileId,kind,details);
  await reg.audit(c,s,a,'document_issue',reference);
  return reference;
}

// Campus policy authorizes issuance, not access to the resulting files.
export async function automatic(c:Client,s:Scope,a:Actor,id:string,event:'admission'|'placement'|'exit',exit?:object){
  const config=await repo.settings(c,s);
  if(event==='exit'){
    if(config.transfer)await generate(c,s,a,id,'Transfer',config,{exit,reuse:true});
    return;
  }
  if(config.cards)await generate(c,s,a,id,'ID Card',config,{reuse:true});
  if(config.bonafide&&event==='admission')await generate(c,s,a,id,'Bonafide',config,{reuse:true});
}
export async function issueDocument(c:Client,s:Scope,a:Actor,id:string,kind:Kind,exit?:object){
  return generate(c,s,a,id,kind,await repo.settings(c,s),{exit});
}
async function preview(c:Client,s:Scope,a:Actor,reference:string,verify=false){
  const doc=await repo.read(c,s,reference);
  if(!doc)fail('Document not found in this campus.');
  if(!verify&&doc.state==='Revoked')fail('This document has been revoked.');
  await reg.audit(c,s,a,verify?'document_verify':'document_read',reference);
  if(verify)return {id:doc.id,serial:doc.serial,state:doc.state,kind:doc.kind,date:doc.date,
    name:doc.details.name,admission:doc.details.admission,term:doc.details.term};
  return {...doc,qr:await QRCode.toDataURL(reference,{width:180,margin:4})};
}
export async function documentAction(c:Client,s:Scope,a:Actor,op:string,body:unknown){
  if(op==='documentSettings'){
    const {config}=z.object({config:settings.optional()}).parse(body);
    if(config){
      await repo.save(c,s,config);
      await reg.audit(c,s,a,'document_settings',s.campusId);
    }
    return {config:config??await repo.settings(c,s)};
  }
  if(op==='documentRoster'||op==='documentBatch'){
    const {section}=z.object({section:uuid}).parse(body);
    if(!(await reg.sections(c,s)).some(t=>t.id===section))fail('Choose an active campus section.');
    if(op==='documentRoster'){
      const {page}=z.object({page:z.number().int().min(1).max(10000)}).parse(body);
      const rows=await repo.roster(c,s,section,page);
      return {rows:rows.slice(0,50),more:rows.length>50};
    }
    const {kind,ids}=z.object({kind:bulk,ids:z.array(uuid).min(1).max(50).refine(v=>new Set(v).size===v.length)}).parse(body);
    const config=await repo.settings(c,s);
    const documents=[];
    for(const id of ids){
      const reference=await generate(c,s,a,id,kind,config,{section,reuse:true});
      documents.push(await preview(c,s,a,reference));
    }
    return {documents};
  }
  const {reference}=z.object({reference:uuid}).parse(body);
  if(op==='documentRevoke'){
    const {reason}=z.object({reason:z.enum(['Lost','Incorrect details','Damaged','Issued in error'])}).parse(body);
    if(!await repo.revoke(c,s,reference,a.profileId,reason))fail('Document unavailable or already revoked.');
    await reg.audit(c,s,a,'document_revoke',reference);
    return {status:'Document revoked.'};
  }
  return {document:await preview(c,s,a,reference,op==='documentVerify')};
}
