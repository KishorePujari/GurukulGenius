import {z} from 'zod';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import type {Client} from '../repositories/people-import.js';
import type {Scope} from '../repositories/enrollment.js';
import {resolveTenantAccessFromToken,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import {AccessDenied} from './timetable.js';
import {featureEnabled} from './feature-policy.js';
import {switches} from '../repositories/governance.js';
import * as school from '../repositories/timetable.js';
import * as repo from '../repositories/surveys.js';

const uuid=z.string().uuid().transform(v=>v.toLowerCase());
const operation=z.enum(['schools','options','list','teachers','create','respond','close','report']);
const title=z.string().trim().min(3).max(160);
export const form=z.object({title,category:z.enum(['Parent satisfaction','Teacher evaluation','Student feedback']),
  audience:z.enum(['PARENT','STUDENT']),teacher:uuid.optional(),deadline:z.string().date(),
  questions:z.array(title).min(1).max(10).refine(q=>new Set(q.map(v=>v.toLowerCase())).size===q.length,'Remove duplicate statements.')})
  .refine(v=>v.category==='Teacher evaluation'?!!v.teacher:!v.teacher&&v.audience===(v.category==='Student feedback'?'STUDENT':'PARENT'),
    'Choose the correct audience and teacher.');
function deny():never{throw new AccessDenied('Survey unavailable for your profile or campus.');}
export function rights(a:Actor){
  if(!a.permissions.includes('surveys.view')||a.disabledFeatures.has('SURVEYS'))deny();
  const participant=['PARENT','STUDENT'].includes(a.roleCode);
  const manage=['COMPANY_CEO','COMPANY_ASSOCIATE','CHAIRMAN_FOUNDER','SUPER_ADMIN','PRINCIPAL','VICE_PRINCIPAL','CAMPUS_ADMIN']
    .includes(a.roleCode)&&a.permissions.includes('surveys.manage');
  if(!participant&&!manage)deny();
  return {participant,manage};
}

const positive=new Set('good great excellent clear helpful kind safe happy supportive satisfied friendly useful love engaging fair responsive'.split(' '));
const negative=new Set('poor bad terrible unclear unhelpful unsafe unhappy disappointed dissatisfied confusing unfair rude slow difficult boring hate'.split(' '));
export function sentiment(text:string){
  if(!text.trim())return '';
  const words=text.toLowerCase().match(/[a-z']+|[.!?,;]/g)||[];
  let plus=false,minus=false;
  words.forEach((word,i)=>{
    if(!positive.has(word)&&!negative.has(word))return;
    const reversed=/^(not|never|no|isn't|wasn't|aren't|don't)$/.test(words[i-1]||'');
    if(positive.has(word)!==reversed)plus=true;else minus=true;
  });
  return plus&&minus?'mixed':plus?'positive':minus?'negative':'unclassified';
}
type Totals={responses:number;sums:string[];favorable:number[];positive:number;negative:number;mixed:number;unclassified:number};
export function report(questions:string[],t:Totals){
  if(t.responses<5)return {suppressed:true};
  const {responses,positive,negative,mixed,unclassified}=t;
  const round=(n:number)=>Math.round(n*100)/100;
  const results=questions.map((question,i)=>({question,mean:round(Number(t.sums[i])/responses),
    favorable:round(t.favorable[i]*100/responses)}));
  const recommendations=results.filter(r=>r.favorable<75).sort((a,b)=>a.favorable-b.favorable).slice(0,3).map(r=>{
    const step=/communicat|inform|update|reply/i.test(r.question)?'Set a weekly update cadence and check response times.':
      /lesson|explain|teach|learn|understand/i.test(r.question)?'Pilot shorter explanations and weekly comprehension checks.':
      /safe|bully|respect/i.test(r.question)?'Review reporting channels and supervision with the safeguarding lead.':
      /feedback|support|help/i.test(r.question)?'Offer regular support hours and track response times.':
      'Assign an owner, test one change and repeat this question next term.';
    return {question:r.question,step};
  });
  return {suppressed:false,responses,results,recommendations,
    average:round(t.sums.reduce((n,v)=>n+Number(v),0)/responses/questions.length),
    sentiment:positive+negative+mixed+unclassified>=5?{positive,negative,mixed,unclassified}:null};
}

export async function perform(c:Client,a:Actor,s:Scope,raw:string,body:unknown){
  const op=operation.parse(raw);
  const {participant,manage}=rights(a);
  if(a.tenantId!==s.institutionId&&(!a.isCompanyRole||participant))deny();
  const {campuses}=await school.options(s.institutionId,a,undefined,c);
  const flags=await switches(c,s.institutionId,'SURVEYS');
  const flag=(type:string,ref:string|null)=>flags.find((r:{scope_type:string;scope_ref_id:string|null})=>
    r.scope_type===type&&r.scope_ref_id===ref)?.is_enabled;
  const visible=campuses.filter((r:{id:string})=>featureEnabled(flag('PRODUCT',null),flag('INSTITUTION',s.institutionId),flag('CAMPUS',r.id)));
  if(op==='options')return {campuses:visible};
  if(!visible.some((r:{id:string})=>r.id===s.campusId))deny();
  if(op==='teachers'||op==='create'){
    if(!manage)deny();
    if(op==='teachers')return {teachers:await repo.teachers(c,s)};
    const v=form.parse(body);
    if(v.teacher&&!(await repo.teachers(c,s)).some(t=>t.id===v.teacher))deny();
    const id=await repo.create(c,s,v);
    if(!id)throw new SetupConflict('Choose today or a later closing date.');
    await repo.audit(c,s,a,id,op);
    return {id};
  }
  const students=participant?(await school.wards(s.institutionId,a,c)).filter(w=>w.campusId===s.campusId).map(w=>w.studentId):[];
  if(participant&&!students.length)deny();
  if(op==='list'){
    const {page}=z.object({page:z.number().int().min(1).max(100000).default(1)}).parse(body);
    const rows=await repo.forms(c,s,a,students,undefined,page);
    return {manage,rows:rows.slice(0,20),more:rows.length>20};
  }
  const {id}=z.object({id:uuid}).parse(body);
  if(op==='close'){
    if(!manage||!await repo.close(c,s,id))deny();
    await repo.audit(c,s,a,id,op);
    return {id};
  }
  const survey=(await repo.forms(c,s,a,students,id))[0];
  if(!survey)deny();
  if(op==='respond'){
    if(!participant||survey.closed)deny();
    const v=z.object({ratings:z.array(z.number().int().min(1).max(5)).length(survey.questions.length),
      comment:z.string().max(1000).default('')}).parse(body);
    if(!await repo.respond(c,s,id,a.accountId,v.ratings,sentiment(v.comment)))
      throw new SetupConflict('This account already responded.');
    return {submitted:true};
  }
  if(!manage||op!=='report'||!survey.closed)deny();
  await repo.audit(c,s,a,id,op);
  return report(survey.questions,await repo.totals(c,s,id));
}
export async function surveys(token:string,raw:string,body:unknown){
  const op=operation.parse(raw);
  const target=op==='schools'?undefined:z.object({institutionId:uuid}).parse(body).institutionId;
  const campus=!target||op==='options'?undefined:z.object({campusId:uuid}).parse(body).campusId;
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target,targetCampusId:campus,
    linkedStudentCampus:target?async(a,id)=>(await school.wards(target,a)).some(w=>w.campusId===id):undefined});
  if(!auth.ok)deny();
  const a=auth.access;
  rights(a);
  if(!target)return {schools:await school.schools(a)};
  return transaction(c=>perform(c,a,{institutionId:target,campusId:campus||''},op,body));
}
