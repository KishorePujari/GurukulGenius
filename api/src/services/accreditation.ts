import {z} from 'zod';
import {SetupConflict} from '../repositories/onboarding.js';
import {workflowTransaction,type Receipt} from '../repositories/offline-workflows.js';
import type {Client} from '../repositories/people-import.js';
import {schools} from '../repositories/timetable.js';
import * as gov from '../repositories/governance.js';
import * as repo from '../repositories/accreditation.js';
import {resolveTenantAccessFromToken,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import {AccessDenied} from './timetable.js';
import {evidence} from './accounting.js';
import {options,rights,secret} from './governance.js';

const uuid=z.string().uuid().transform(v=>v.toLowerCase());
const scope=z.object({institutionId:uuid,campusId:uuid.nullish().transform(v=>v??null)});
const title=z.string().trim().min(2).max(140);
const notes=z.string().trim().min(2).max(2000);
const day=z.string().date().refine(v=>v>='1900-01-01');
const positive=z.number().int().min(1).max(100);
const operation=z.enum(['schools','options','list','detail','create','indicator','assess','decide','file','evidence']);
const key=z.object({id:uuid});
const revision=key.extend({revision:z.number().int().positive()});
const assessment=z.object({indicator:uuid,score:z.number().int().min(0).max(100),notes,
  improvement:notes.optional(),due:day.optional(),file:z.unknown().optional(),evidenceId:uuid.optional()});
function deny():never{throw new AccessDenied('Accreditation unavailable for this scope.');}
function conflict(message:string):never{throw new SetupConflict(message);}

export function summarize(items:repo.Indicator[],reviews:repo.Review[]){
  const grouped=new Map<string,repo.Review[]>();
  for(const r of reviews){
    if(!grouped.has(r.indicator_id))grouped.set(r.indicator_id,[]);
    grouped.get(r.indicator_id)!.push(r);
  }
  let assessed=0,met=0,attached=0,overdue=0,weighted=0,weight=0;
  const indicators=items.map(item=>{
    const history=grouped.get(item.id)||[];
    const current=history[0];
    if(current){
      assessed++;
      if(current.score>=item.target)met++;
      else if(current.overdue)overdue++;
      if(current.attached)attached++;
      weight+=item.weight;
      weighted+=item.weight*current.score;
    }
    return {...item,history};
  });
  const ready=items.length>0&&assessed===items.length&&attached===items.length;
  return {indicators,stats:{total:items.length,assessed,met,attached,overdue,open:assessed-met,ready,
    score:weight?Math.round(weighted*10/weight)/10:null}};
}
export function nextStage(stage:string,decision:string,stats:ReturnType<typeof summarize>['stats']){
  if(stage==='Draft'&&decision==='Submit'&&stats.ready)return 'Review';
  if(stage==='Review'&&decision==='Return')return 'Draft';
  if(stage==='Review'&&decision==='Finalize'&&stats.ready&&!stats.open)return 'Final';
  return conflict('Check the review stage, scores, supporting evidence and outstanding improvements.');
}

export async function perform(c:Client,a:Actor,s:gov.Scope,raw:string,body:unknown){
  const op=operation.parse(raw);
  const access=await options(c,a,s.institutionId,'ACCREDITATION');
  if(op==='options')return access;
  if(!access.scopes.some(v=>v.id===s.campusId))deny();
  const {manage}=access;
  if(op==='list')return {cycles:await repo.cycles(c,s),manage};
  if(op!=='detail'&&!manage)deny();
  if(op==='create'){
    const id=await repo.create(c,s,z.object({name:title,framework:title,deadline:day}).parse(body));
    await repo.audit(c,s,a,id,op);
    return {id};
  }
  let link=false;
  if(manage&&a.permissions.includes('governance.view')&&a.permissions.includes('governance.manage')&&!a.disabledFeatures.has('GOVERNANCE')){
    const governance=await options(c,a,s.institutionId);
    link=governance.scopes.some(v=>v.id===s.campusId);
  }
  if(op==='evidence'){
    if(!link)deny();
    const {query}=z.object({query:z.string().trim().max(140).default('')}).parse(body);
    return {files:await repo.evidence(c,s,undefined,query)};
  }
  const {id}=key.parse(body);
  if(op==='file'){
    let row=await repo.file(c,s,id,secret());
    if(row?.evidence_id){
      if(!link)deny();
      row=await gov.file(c,s,row.evidence_id,secret());
    }
    if(!row?.bytes)deny();
    await repo.audit(c,s,a,id,'Download');
    return {mime:row.mime,content:row.bytes.toString('base64')};
  }
  const cycle=await repo.cycle(c,s,id,op!=='detail');
  if(!cycle)deny();
  const items=await repo.indicators(c,s,id);
  if(op==='detail')return {cycle,manage,link,owners:manage?await gov.owners(c,s):[],decisions:await repo.decisions(c,s,id),
    ...summarize(items,await repo.reviews(c,s,id))};
  const rev=revision.parse(body).revision;
  if(cycle.revision!==rev)conflict('This cycle changed. Refresh and try again.');
  if(cycle.stage==='Final'||(cycle.stage!=='Draft'&&op!=='decide'))conflict('This cycle is locked.');
  if(op==='indicator'){
    const v=z.object({domain:title,name:title,owner:uuid,target:positive,weight:positive}).parse(body);
    if(!(await gov.owners(c,s)).some((p:{id:string})=>p.id===v.owner))conflict('Choose an active owner in this scope.');
    await repo.add(c,s,id,v);
  }else if(op==='assess'){
    const v=assessment.parse(body);
    const item=items.find(i=>i.id===v.indicator);
    if(!item)deny();
    if(v.score<item.target&&(!v.improvement||!v.due))conflict('Add an improvement action and a due date.');
    if(v.score>=item.target&&(v.improvement||v.due))conflict('Only below-target scores require an action.');
    if(v.evidenceId){
      if(!link||!(await repo.evidence(c,s,v.evidenceId)).length)deny();
      if(v.file)conflict('Choose one evidence source.');
    }
    await repo.assess(c,s,a.profileId,{...v,revision:rev},v.file?{...evidence(v.file),key:secret()}:undefined);
  }else if(op==='decide'){
    const v=z.object({decision:z.enum(['Submit','Return','Finalize']),notes}).parse(body);
    const {stats}=summarize(items,await repo.reviews(c,s,id,true));
    await repo.advance(c,s,id,a.profileId,nextStage(cycle.stage,v.decision,stats),v.notes);
  }else deny();
  if(op!=='decide')await repo.advance(c,s,id,a.profileId,cycle.stage);
  await repo.audit(c,s,a,id,op);
  return {id};
}

export async function accreditation(token:string,raw:string,body:unknown,receipt?:Receipt){
  const op=operation.parse(raw);
  const s=op==='schools'?undefined:scope.parse(body);
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:s?.institutionId,targetCampusId:s?.campusId??undefined});
  if(!auth.ok)deny();
  const a=auth.access;
  rights(a,'ACCREDITATION');
  const institutions=await schools(a);
  if(!s)return {schools:institutions};
  if(!institutions.some((r:{id:string})=>r.id===s.institutionId))deny();
  if(receipt&&(receipt.institutionId!==s.institutionId||receipt.campusId!==s.campusId||
    !['create','indicator','assess'].includes(op)))deny();
  return workflowTransaction(receipt,a,c=>perform(c,a,s,op,body));
}
