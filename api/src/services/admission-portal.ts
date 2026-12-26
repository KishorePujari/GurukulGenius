import {createHash} from 'node:crypto';
import {z} from 'zod';
import {env} from '../config.js';
import type {Client} from '../repositories/people-import.js';
import {SetupConflict,transaction} from '../repositories/onboarding.js';
import * as repo from '../repositories/admission-portal.js';
import * as reg from '../repositories/enrollment.js';
import {plans} from '../repositories/fees.js';
import {enabled} from './giving.js';
import {directory,lookup} from './fees-gateway-service.js';
import {destination} from './payment-routes.js';
import {rules} from '../repositories/payment-routes.js';
import {decision} from './giving-payments.js';
import {resolveLink} from './billing.js';
import type {TenantAccessProfile} from './tenant-access-service.js';
import {resolveRegistration} from './students-service.js';
import {defaultBoard,registrationBoards} from '../repositories/registration-answers.js';
import {applicationAnswers,questions,documents,proofPlan} from './registration-answers.js';

export async function intakePolicy(c:Client,s:reg.Scope,board?:string|null){
  const policy=await resolveRegistration(c,s.institutionId,s.campusId,board||await defaultBoard(c,s.institutionId,s.campusId));
  if(!policy.ok)throw new SetupConflict('Campus unavailable.');
  return policy;
}

import {displayName} from './display-name.js';
const uuid=z.string().uuid(),name=z.string().trim().min(1).max(80).regex(/\p{L}/u).transform(displayName);
export const application=z.object({
  dob:z.string().date().refine(v=>v>='1900-01-01'&&Date.parse(v)<Date.now(),'Enter a valid birth date.'),
  gender:z.enum(['MALE','FEMALE','OTHER','PREFER_NOT_TO_SAY']),
  previous:z.string().trim().max(120),declared:z.literal(true)
});
export const contact=z.object({first:name,last:name.or(z.literal('')),parent:name,relation:z.enum(['Father','Mother']),mobile:z.string().regex(/^\d{10}$/)});
const context=z.object({institutionId:uuid,campusId:uuid,portal:uuid});
const fail=(msg='Application unavailable.'):never=>{throw new SetupConflict(msg);};
export async function feesEnabled(c:Client,s:reg.Scope){
  return (await enabled(c,s.institutionId,'FEES_MANAGEMENT'))(s.campusId);
}
async function route(c:Client,s:reg.Scope){
  const account=destination(await rules(c,s.institutionId,s.campusId),await directory(c,s.institutionId),[{name:'Admissions'}]);
  if(account?.mode!=='live')return fail('A live Admissions payment route is required.');
  return account;
}
export async function configure(c:Client,s:reg.Scope,a:TenantAccessProfile,t:reg.Section,op:string,body:unknown){
  if(op==='merit'){
    const page=z.object({page:z.number().int().min(1).max(100000).default(1)}).parse(body).page;
    const rows=await repo.merit(c,s,t.id,page);
    return {rows:rows.slice(0,50),more:rows.length>50};
  }
  const current=await repo.portal(c,s,t.id,true);
  const finance=a.permissions.includes('fees.plan.manage')&&!a.disabledFeatures.has('FEES_MANAGEMENT')&&await feesEnabled(c,s);
  const options:{id:string;name:string;total:string}[]=finance?await plans(c,{...s,yearId:t.year}):[];
  const boards=(await registrationBoards(c,s.institutionId,s.campusId)).rows.map((b:{id:string;board_name:string})=>({id:b.id,name:b.board_name}));
  if(op==='portal')return {current,finance,boards,plans:options.map(({id,name,total})=>({id,name,total}))};
  const {amount,plan,open,boardId}=z.object({amount:z.number().int().min(0).max(10000000),plan:uuid.nullable(),
    open:z.boolean(),boardId:uuid.nullish()}).parse(body);
  const board=boardId??current?.board_id??(boards.length===1?boards[0].id:null);
  if((board&&(open||board!==current?.board_id)&&!boards.some((b:{id:string})=>b.id===board))||
    (open&&boards.length>1&&!board))fail('Choose an enabled education board.');
  if((amount!==(current?.amount??0)||plan!==(current?.plan??null))&&!finance)fail('Fee plan management permission required.');
  if(open){
    if(env.STUDENT_PII_SECRET.trim().length<32)fail('Configure student encryption before publishing.');
    if((amount||plan)&&!await feesEnabled(c,s))fail('Fees are disabled.');
    if(plan&&finance&&!options.some(p=>p.id===plan))fail('Invalid fee plan.');
    if(amount){if(amount<100)fail('Minimum fee is INR 1.');await route(c,s);}
  }
  const result=await repo.publish(c,s,t.id,open,amount,plan,board,t.classOnly);
  await reg.audit(c,s,a,op,result.id);
  return result;
}
export async function guest(c:Client,op:string,body:unknown){
  const s=context.parse(body);
  if(env.STUDENT_PII_SECRET.trim().length<32)fail();
  for(const code of ['STUDENT_MANAGEMENT','ADMISSIONS']){
    if(!(await enabled(c,s.institutionId,code))(s.campusId))fail();
  }
  await reg.lock(c,s);
  const p=await repo.portal(c,s,s.portal);
  if(!p||p.setup_stage!=='LIVE')fail();
  const newIntake=['info','save','apply'].includes(op);
  if(newIntake){
    const {rows}=await registrationBoards(c,s.institutionId,s.campusId);
    const available=p.board_id?rows.some((b:{id:string})=>b.id===p.board_id):rows.length<=1;
    if(!available)
      fail('The school needs to confirm the education board before accepting applications.');
  }
  const t=(await reg.sections(c,s,true,newIntake?undefined:p.offering_id)).find(t=>t.id===(p.section_id??p.offering_id));
  if(!t)return fail();
  const header={school:p.school,campus:p.campus,section:[t.term,t.course,t.label].filter(Boolean).join(' / ')};
  if(op==='info'){
    if(!p.enabled||!t.current)fail('Applications closed.');
    const policy=await intakePolicy(c,s,p.board_id);
    return {...header,boardId:p.board_id,amount:p.amount,revision:policy.publishedRevision,fields:questions(policy,'Application'),documents:documents(policy)};
  }
  const key=z.object({key:z.string().regex(/^[a-f0-9]{64}$/)}).parse(body).key;
  const digest=createHash('sha256').update(key).digest('hex');
  if(op==='apply'||op==='save'){
    const amount=z.object({amount:z.number().int()}).parse(body).amount;
    const submittedBoard=z.object({boardId:uuid.nullish()}).parse(body).boardId;
    if(!p.enabled||!t.current||amount!==p.amount||(submittedBoard??null)!==p.board_id)fail('Intake changed. Reload before applying.');
    if((amount||p.plan)&&!await feesEnabled(c,s))fail();
    if(amount)await route(c,s);
    const person=contact.parse(body);
    const id=await reg.enquire(c,s,t.id,null,person,'Online',t.classOnly);
    if(op==='apply'){
      const policy=await intakePolicy(c,s,p.board_id),form=application.parse(body);
      await reg.review(c,s,id,'Applied',{form:{...form,registration:applicationAnswers(policy,body,person,form),...proofPlan(policy,form.previous)}});
    }
    await repo.attach(c,s,id,p.id,digest);
    await repo.audit(c,s,id,op);
    return {submitted:true};
  }
  const x=await repo.intake(c,s,p.id,digest);
  if(!x)fail();
  const id=x.request_id;
  if(op==='status'){
    const policy=await intakePolicy(c,s,x.board_id);
    const request=await reg.request(c,s,id,true);
    const offer=x.offered&&['Verified','Admitted'].includes(x.status)?
      {name:x.applicant,issued:x.offered,expires:x.expires,accepted:x.accepted}:null;
    return {...header,id,status:x.status,amount:x.amount,paid:x.paid_at,assessment:x.assessment,
      revision:policy.publishedRevision,fields:x.status==='Enquiry'?questions(policy,'Application'):[],
      documents:request.form?.documents??documents(policy,request.form?.previous),
      requiredDocuments:request.form?.requiredDocuments,
      offer,checks:x.checks,invoiced:!!x.invoice,files:(await repo.files(c,s,id)).map((f:{kind:string})=>f.kind)};
  }
  if(!t.current)fail('Intake ended.');
  if(op==='resume'){
    if(x.status!=='Enquiry')fail('Application already submitted.');
    if((x.amount||x.plan)&&!await feesEnabled(c,s))fail();
    if(x.amount)await route(c,s);
    const policy=await intakePolicy(c,s,x.board_id),form=application.parse(body);
    const request=await reg.request(c,s,id,true);
    await reg.review(c,s,id,'Applied',{form:{...form,registration:applicationAnswers(policy,body,request.data,form),...proofPlan(policy,form.previous)}});
  }else if(op==='upload'){
    const {kind,image}=z.object({kind:z.enum(['birth','guardian','school']),image:z.string().max(500000).regex(/^\/9j\/[A-Za-z0-9+/]+={0,2}$/)}).parse(body);
    const bytes=Buffer.from(image,'base64');
    const request=await reg.request(c,s,id,true);
    if(request.form?.documents&&!request.form.documents.includes(kind)||x.checks?.[kind]==='Not required')fail();
    if(bytes.length<32||bytes.readUInt16BE(bytes.length-2)!==0xffd9)fail('Invalid JPEG.');
    if(!['Applied','Scheduled','Qualified','Waiting','Reserved'].includes(x.status)||x.checks?.[kind]==='Verified')fail();
    await repo.proof(c,s,id,kind,image);
  }else if(op==='accept'){
    if(x.status!=='Verified'||x.accepted||!x.expires||x.expires.getTime()<=Date.now())fail('Offer unavailable or expired.');
    await repo.letter(c,s,id);
  }else if(op==='pay'){
    if(x.status!=='Applied'||!x.amount||x.paid_at||!await feesEnabled(c,s))fail();
    if(x.reference)return {intent:x as repo.Intent};
    const intent=await repo.start(c,s,id,await route(c,s));
    await repo.audit(c,s,id,op);
    return {intent:intent as repo.Intent};
  }else return fail();
  await repo.audit(c,s,id,op);
  return {saved:true};
}

async function refresh(p:repo.Intent,checkout=false){
  const account=await lookup(p.institution_id,p.merchant);
  if(!account||account.mode!=='live'||account.fingerprint!==p.fingerprint)return fail('Original payment account unavailable.');
  const expires=Math.floor(p.started.getTime()/1000)+1800;
  const now=Math.floor(Date.now()/1000);
  const link=await resolveLink(p,account.key,account.secret,'Admission application',expires,checkout&&expires-now>960);
  if(!link&&now<expires+120)return {message:'Payment is pending. Please check again later.'};
  const result=decision(link,account.mode);
  if(result.status==='Review')return fail('Contact the school for payment review. Do not pay again.');
  const expired=['Expired','Cancelled'].includes(result.status);
  const updated=await transaction(c=>repo.settle(c,p,link?.id??null,result.payment,expired));
  return {url:updated&&checkout&&link?.status==='created'?link.short_url:undefined,
    message:expired?'Checkout expired. Start a new payment.':result.status};
}
export async function publicAdmission(op:string,body:unknown){
  const out=await transaction(c=>guest(c,op,body));
  return 'intent' in out&&out.intent?refresh(out.intent,true):out;
}
export async function admissionPayments(){
  for(const p of await repo.pending()){
    try{await refresh(p);}catch{console.error('admission_payment_check_failed',{reference:p.reference});}
  }
}
