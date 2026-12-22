import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {lock,type Scope} from '../repositories/enrollment.js';
import type {Client} from '../repositories/people-import.js';
import {resolveTenantAccessFromToken,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import {AccessDenied} from './timetable.js';
import {featureEnabled} from './feature-policy.js';
import {switches} from '../repositories/governance.js';
import {readOnly} from '../repositories/support.js';
import * as school from '../repositories/timetable.js';
import * as alumni from '../repositories/alumni.js';
import * as controls from '../repositories/giving-controls.js';
import {publication} from '../repositories/public-giving.js';
import QRCode from 'qrcode';
import * as repo from '../repositories/giving.js';
import {invoices} from '../repositories/fees.js';
import * as payments from '../repositories/giving-payments.js';
import {givingRoute,refreshGiving} from './giving-payments.js';
import {feeAction} from './manual-fees.js';
import * as utilization from './giving-utilization.js';
import * as funds from '../repositories/giving-utilization.js';
import {categories} from './books.js';

const operation=z.enum(['schools','options','list','donors','contributions','detail','create','donor','pledge','cancel','receive','close','impact','invoices','award','checkout','check','receipt','refund','recheck','approve','reject','payout','retry','publish','unpublish','expense','grant','reviewSpend','paySpend','certify','students','certificate']);
const uuid=z.string().uuid().transform(v=>v.toLowerCase());
const amount=z.number().int().positive().max(100000000000);
const label=z.string().trim().min(2).max(100);
const text=z.string().trim().min(3).max(500);
const filter=z.object({page:z.number().int().min(1).max(100000).default(1),q:z.string().trim().max(80).default('')});
const campaign=z.object({kind:z.enum(['Alumni fund','Donation','Sponsorship','Scholarship','Community project']),
  title:label,purpose:text,goal:amount,deadline:z.string().date(),restriction:z.union([categories,z.literal('')]).optional()});
function deny():never{throw new AccessDenied('Giving unavailable for this profile or campus.');}
function check(value:unknown,message='Record unavailable or changed. Refresh and try again.'):asserts value{
  if(!value)throw new SetupConflict(message);
}
export function rights(a:Actor){
  const has=(p:string)=>a.permissions.includes(p);
  if(!has('giving.view')||a.disabledFeatures.has('GIVING'))deny();
  const graduate=['STUDENT','ALUMNI_USER'].includes(a.roleCode)&&has('alumni.view')&&!a.disabledFeatures.has('ALUMNI');
  const manage=has('giving.manage')&&['COMPANY_CEO','COMPANY_ASSOCIATE','CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','ALUMNI_COORDINATOR'].includes(a.roleCode);
  if(!graduate&&!manage)deny();
  const finance=manage&&!a.disabledFeatures.has('FEES_MANAGEMENT');
  return {graduate,manage,collect:finance&&has('fees.collect'),award:finance&&has('fees.discount.request')};
}
export function balance(received:string,awards:{status:string;amount:string}[]){
  const sum=(status:string)=>awards.filter(x=>x.status===status).reduce((n,x)=>n+BigInt(x.amount),0n);
  const pending=sum('Pending'),approved=sum('Approved');
  return {pending:String(pending),approved:String(approved),available:String(BigInt(received)-pending-approved)};
}
export async function enabled(c:Client,institution:string,code:string){
  const flags=await switches(c,institution,code);
  const flag=(type:string,ref:string|null)=>flags.find((f:{scope_type:string;scope_ref_id:string|null})=>f.scope_type===type&&f.scope_ref_id===ref)?.is_enabled;
  return (campus:string)=>featureEnabled(flag('PRODUCT',null),flag('INSTITUTION',institution),flag('CAMPUS',campus));
}
export async function perform(c:Client,a:Actor,s:Scope,raw:string,body:unknown){
  const op=operation.parse(raw),access=rights(a);
  const {graduate,manage}=access;
  const institution=s.institutionId;
  if(institution!==a.tenantId&&(!a.isCompanyRole||graduate))deny();
  const active=await enabled(c,institution,'GIVING');
  const campuses:{id:string;name:string}[]=[];
  if(graduate){
    const people=await alumni.identities(institution,a.accountId,c);
    const careers=await enabled(c,institution,'ALUMNI');
    for(const p of people){
      if(!p.graduate||!active(p.campus)||!careers(p.campus)||people.filter(x=>x.campus===p.campus).length!==1)continue;
      const member=await alumni.member(c,{institutionId:institution,campusId:p.campus,account:a.accountId,student:p.student,manage:false});
      if(member?.state==='Approved')campuses.push({id:p.campus,name:p.campus_name});
    }
  }else{
    const options=await school.options(institution,a,undefined,c);
    for(const p of options.campuses)if(active(p.id))campuses.push(p);
  }
  if(op==='options')return {campuses};
  if(!campuses.some(p=>p.id===s.campusId))deny();
  const finance=!a.disabledFeatures.has('FEES_MANAGEMENT')&&(await enabled(c,institution,'FEES_MANAGEMENT'))(s.campusId);
  if(!finance)access.collect=access.award=false;
  const books=utilization.permissions(a,finance&&manage);
  const {page,q}=filter.parse(body);
  const paged=(rows:unknown[])=>({rows:rows.slice(0,20),more:rows.length>20});
  if(op==='list')return {...access,categories:categories.options,demo:await readOnly(c,s),...paged(await repo.campaigns(c,s,undefined,page))};
  if(!manage&&!['detail','pledge','cancel','checkout','check','receipt','certificate'].includes(op))deny();
  if(op==='donors')return paged(await repo.donors(c,s,q,page));
  if(op==='contributions'){
    const {id}=z.object({id:uuid}).parse(body);
    await repo.audit(c,s,a,id,op);
    return paged(await repo.contributions(c,s,id,page));
  }
  if(!['detail','invoices','receipt','certificate','students'].includes(op))await lock(c,s);
  async function saved(id:string){
    check(id);
    await repo.audit(c,s,a,id,op);
    return {id};
  }
  if(op==='create')return saved(await repo.create(c,s,campaign.parse(body)));
  if(op==='donor'){
    const v=z.object({label,kind:z.enum(['Individual','Organization'])}).parse(body);
    return saved(await repo.donor(c,s,v.label,v.kind));
  }
  const id=op==='receipt'&&z.object({id:uuid.optional()}).parse(body).id===undefined
    ?await controls.campaign(c,s,z.object({pledgeId:uuid}).parse(body).pledgeId)
    :z.object({id:uuid}).parse(body).id;
  if(!id)deny();
  const item=(await repo.campaigns(c,s,id))[0];
  if(!item)deny();
  const account=graduate?a.accountId:null;
  const scholarship=item.kind==='Scholarship'&&access.award;
  const payer=access.collect||graduate;
  if(op==='publish'||op==='unpublish'){
    if(!manage||!a.permissions.includes('fees.collect'))deny();
    const publish=op==='publish';
    const {monthly}=z.object({monthly:z.boolean().default(false)}).parse(body);
    if(publish){
      check(access.collect&&!item.closed,'Only open campaigns with Fees enabled can be published.');
      check(await givingRoute(c,s),'Configure a Giving payment account first.');
      check(publicLink(institution,'preview'),'Configure GIVING_WEB_BASE_URL first.');
    }
    await publication(c,s,id,{publish,monthly});
    return saved(id);
  }
  const canRefund=access.collect&&a.permissions.includes('fees.refund');
  const canCheck=access.collect&&a.permissions.includes('fees.refund.approve');
  const reconcile=access.collect&&a.permissions.includes('fees.reconcile');
  const liveRefunds=process.env.FEE_ALLOW_LIVE_REFUNDS==='true';
  if(op==='certificate'){
    if(graduate&&!(await repo.history(c,s,id,account,false)).some((p:{state:string})=>['Received','Refunded'].includes(p.state)))deny();
    const cert=z.object({certificate:z.string().uuid()}).parse(body).certificate;
    const certificate=await funds.certificate(c,s,id,cert);
    if(!certificate)deny();
    await repo.audit(c,s,a,cert,op);
    return {certificate};
  }
  if(['expense','grant','reviewSpend','paySpend','certify','students'].includes(op)){
    if(!books||!(['reviewSpend','certify'].includes(op)?books.approve:books.manage))deny();
    if(op==='students'){
      if(!scholarship)deny();
      await repo.audit(c,s,a,id,op);
      return paged(await funds.students(c,s,q,page));
    }
    if(op==='grant'&&!scholarship)deny();
    return saved(await utilization.spend(c,s,a,item,op,body));
  }
  const available=async()=>BigInt((await utilization.report(c,s,item)).available);
  if(op==='refund'||op==='recheck'){
    if(op==='refund'?!canRefund:!reconcile)deny();
    const {pledgeId,reason}=z.object({pledgeId:uuid,reason:text}).parse(body);
    if(op==='refund'){
      const receipt=await payments.receipt(c,s,id,pledgeId,null);
      check(receipt?.posted&&!receipt.refunded,'Only posted, unrefunded receipts are eligible.');
      check(receipt.method!=='Razorpay'||liveRefunds,'Online refunds are disabled.');
      check(BigInt(receipt.amount)<=await available(),'Funds reserved for spending, scholarships or refunds.');
    }
    return saved(await controls.request(c,s,id,pledgeId,a.accountId,reason,op==='refund'?'Refund':'Recheck'));
  }
  if(['approve','reject','payout','retry'].includes(op)){
    if(op==='payout'?!canRefund:!canCheck)deny();
    const {control}=z.object({control:uuid}).parse(body);
    const row=(await controls.register(c,s,id,a.accountId)).find((x:{id:string})=>x.id===control);
    check(row);
    if(op!=='payout'&&row.mine)deny();
    let reference;
    if(op==='payout'){
      check(row.kind==='Refund'&&['Cash','Bank','UPI'].includes(row.method));
      reference=z.object({reference:z.string().trim().toUpperCase().regex(/^[A-Z0-9._/-]{3,64}$/)}).parse(body).reference;
    }
    if(op==='retry')check(row.state==='Review'&&row.method==='Razorpay');
    if(op==='approve'||op==='reject')check(row.state==='Requested');
    if(op!=='reject'&&row.method==='Razorpay')check(liveRefunds,'Online refunds are disabled.');
    const state=op==='reject'?'Rejected':op==='payout'?'Processed':row.kind==='Recheck'?'Rechecked':'Queued';
    await controls.change(c,s,control,a.accountId,a.profileId,state,reference);
    return saved(control);
  }
  const online=async()=>payer&&!a.disabledFeatures.has('FEES_MANAGEMENT')&&(await enabled(c,institution,'FEES_MANAGEMENT'))(s.campusId);
  if(op==='receipt'||op==='checkout'||op==='check'){
    if(!payer)deny();
    const {pledgeId}=z.object({pledgeId:uuid}).parse(body);
    if(op==='receipt'){
      const receipt=await payments.receipt(c,s,id,pledgeId,account);
      if(!receipt)deny();
      await repo.audit(c,s,a,pledgeId,op);
      return {receipt};
    }
    if(!await online())deny();
    const route=op==='checkout'?await givingRoute(c,s):undefined;
    const intent=await payments.reserve(c,s,id,pledgeId,account,a,route);
    check(intent,'Payment unavailable. Refresh the pledge or check the payment account.');
    if(op==='checkout')check(route&&route.fingerprint===intent.fingerprint&&route.mode===intent.mode&&route.merchant===intent.merchant,
      'Payment routing changed. Check the existing payment instead.');
    await repo.audit(c,s,a,intent.id,op);
    return {intent};
  }
  if(op==='detail'){
    const share=manage&&a.permissions.includes('fees.collect')?await publication(c,s,id):undefined;
    const url=share?.code?publicLink(institution,share.code):undefined;
    const awards=scholarship?await repo.awards(c,s,id):[];
    const pledges=await repo.history(c,s,id,account,access.collect);
    const utilizationReport=manage||pledges.some((p:{state:string})=>['Received','Refunded'].includes(p.state))
      ?await utilization.report(c,s,item):undefined;
    await repo.audit(c,s,a,id,op);
    return {item,utilization:utilizationReport,books,spending:books?await funds.register(c,s,id,a.accountId):undefined,
      onlineMode:await online()?(await givingRoute(c,s))?.mode:undefined,pledges,updates:utilizationReport?.updates??await repo.updates(c,s,id),
      ...(share?{sharing:{monthly:share.monthly,published:!!share.code,url,qr:url?await QRCode.toDataURL(url,{width:360}):undefined}}:{}),
      ...(access.collect?{canRefund,canCheck,reconcile,liveRefunds,controls:await controls.register(c,s,id,a.accountId)}:{}),
      ...(scholarship?{awards,funds:{...balance(item.received,awards),available:utilizationReport!.available},years:(await school.options(institution,a,undefined,c)).years}:{})};
  }
  if(op==='pledge'){
    check(!item.closed,'This campaign is no longer accepting pledges.');
    const v=z.object({amount,terms:text.optional(),donor:uuid.optional()}).parse(body);
    if(item.kind==='Sponsorship')check(v.terms,'Describe the sponsorship commitment.');
    if(graduate&&v.donor)deny();
    const donor=graduate?await repo.donor(c,s,'Alumnus '+randomUUID().slice(0,12),'Alumnus',a.accountId):v.donor;
    if(!donor)deny();
    return saved(await repo.pledge(c,s,id,donor,v.amount,account,v.terms));
  }
  if(op==='cancel'||op==='receive'){
    const {pledgeId}=z.object({pledgeId:uuid}).parse(body);
    if(op==='receive'&&!access.collect)deny();
    const payment=op==='receive'?z.object({method:z.enum(['Cash','Bank','UPI']),amount,
      reference:z.string().trim().toUpperCase().regex(/^[A-Z0-9._/-]{3,64}$/)}).parse(body):undefined;
    return saved(await repo.settle(c,s,id,pledgeId,account,payment));
  }
  if(op==='close')return saved(await repo.close(c,s,id));
  if(op==='impact'){
    const v=z.object({day:z.string().date(),outcome:text,beneficiaries:z.number().int().min(0).max(10000000)}).parse(body);
    return saved(await repo.impact(c,s,id,v));
  }
  if(!scholarship||!['invoices','award'].includes(op))deny();
  const {yearId}=z.object({yearId:uuid}).parse(body);
  if(!(await school.options(institution,a,undefined,c)).years.some((y:{id:string})=>y.id===yearId))deny();
  const term={...s,yearId};
  if(op==='invoices'){
    const items:{id:string;name:string;plan:string;balance:string;due:string;enrolled:boolean;cancelled:boolean;
      pending:boolean;special:boolean}[]=await invoices(c,term,undefined,q,page);
    await repo.audit(c,s,a,id,op);
    return {more:items.length>25,rows:items.slice(0,25).filter(i=>i.enrolled&&!i.cancelled&&!i.pending&&!i.special&&Number(i.balance)>0)
      .map(i=>({id:i.id,name:i.name,plan:i.plan,balance:i.balance,due:i.due}))};
  }
  const v=z.object({invoice:uuid,amount}).parse(body);
  check(BigInt(v.amount)<=await available(),'Insufficient unallocated receipts.');
  const invoice=(await invoices(c,term,undefined,'',1,v.invoice))[0];
  check(invoice?.enrolled,'Choose an active student invoice.');
  const result=await feeAction(c,a,term,'request',{...v,note:'Scholarship: '+item.title});
  const request=z.object({id:uuid}).parse(result);
  await repo.award(c,s,id,request.id);
  return saved(request.id);
}
export function publicLink(school:string,code:string){
  const base=process.env.GIVING_WEB_BASE_URL||(process.env.NODE_ENV!=='production'?'http://localhost:3000/':'');
  if(!URL.canParse(base))return;
  const url=new URL('donate.html',base);
  if(url.protocol!=='https:'&&!(process.env.NODE_ENV!=='production'&&url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))return;
  if(url.username||url.password)return;
  url.search=new URLSearchParams({school,code}).toString();
  return url.href;
}
export async function giving(token:string,raw:string,body:unknown){
  const op=operation.parse(raw);
  const target=op==='schools'?undefined:z.object({institutionId:uuid}).parse(body).institutionId;
  const campus=!target||op==='options'?undefined:z.object({campusId:uuid}).parse(body).campusId;
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target,targetCampusId:campus,
    linkedStudentCampus:target?async(a,id)=>['STUDENT','ALUMNI_USER'].includes(a.roleCode)&&
      (await alumni.identities(target,a.accountId)).some(r=>r.campus===id&&r.graduate):undefined});
  if(!auth.ok)deny();
  const a=auth.access;
  rights(a);
  const institutions=await school.schools(a);
  if(!target)return {schools:institutions};
  if(!institutions.some((r:{id:string})=>r.id===target))deny();
  const result=await transaction(c=>perform(c,a,{institutionId:target,campusId:campus||''},op,body));
  if('intent' in result&&result.intent)return refreshGiving(result.intent,op==='checkout');
  return result;
}
