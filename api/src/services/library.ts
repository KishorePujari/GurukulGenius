import {z} from 'zod';
import * as repo from '../repositories/library.js';
import * as stock from '../repositories/library-stock.js';
import {wake} from '../repositories/library-reminders.js';
import * as school from '../repositories/timetable.js';
import {lock,sections,type Scope} from '../repositories/enrollment.js';
import {reading} from './library-reading.js';
import * as digital from '../repositories/library-reading.js';
import {workflowTransaction,type Receipt} from '../repositories/offline-workflows.js';
import {SetupConflict} from '../repositories/onboarding.js';
import type {Client} from '../repositories/people-import.js';
import {AccessDenied} from './timetable.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';

const uuid=z.string().uuid(),label=z.string().trim().min(1).max(120),barcode=label.max(64).toUpperCase();
const member=z.object({kind:z.enum(['Staff','Student']),borrower:uuid});
export type Member=z.infer<typeof member>;
const policy=z.object({days:z.number().int().min(1).max(365),limit:z.number().int().min(1).max(100),
  renewals:z.number().int().min(0).max(20),grace:z.number().int().min(0).max(90),rate:z.number().int().min(0).max(100000)});
export type Policy=z.infer<typeof policy>;
const actions=z.enum(['schools','options','wards','list','borrowers','policy','title','copy','status','reserve','cancel','issue','renew','return','settle',
  'scan','stockStart','stockList','stockScan','stockReview','stockClose',
  'resource','hide','open','current','progress','recommend','report','sections']);
type Action=z.infer<typeof actions>;
const query=z.object({tab:z.enum(['Catalog','Copies','Issued','Waiting','Returned','Overdue','Fines','Digital','Reading','Recommended','Reports']).default('Catalog'),
  q:z.string().trim().max(100).default(''),page:z.number().int().positive().max(100000).default(1)});
const base=z.object({manage:z.boolean().default(false),studentId:uuid.optional()});
const scope=base.extend({institutionId:uuid,campusId:uuid});
function deny():never {throw new AccessDenied('Library access unavailable for this profile or selection.');}
function check(value:unknown,message:string):asserts value {if (!value) throw new SetupConflict(message);}
const family=(a:Actor)=>['PARENT','STUDENT'].includes(a.roleCode);
const same=(a:Member,b:Member)=>a.kind===b.kind&&a.borrower===b.borrower;
export function allowed(a:Actor,manage:boolean,action:Action) {
  if (a.disabledFeatures.has('LIBRARY_MANAGEMENT')||!a.permissions.includes(manage?'library.manage':'library.view')) deny();
  if (manage&&family(a)) deny();
  const self=['STUDENT','TEACHER'].includes(a.roleCode);
  if (!manage&&!['schools','options','wards','list','open'].includes(action)&&!(self&&['reserve','cancel','renew'].includes(action))
      &&!(a.roleCode==='STUDENT'&&['progress','current'].includes(action))) deny();
  return {manage,reserve:manage||self};
}
export function fine(p:Policy,late:number) {return Math.max(0,late-p.grace)*p.rate;}
export async function circulate(c:Client,s:Scope,a:Actor,action:Action,body:unknown) {
  const {manage,studentId}=base.parse(body);
  const access=allowed(a,manage,action);
  const {tab,q,page}=query.parse(body);
  const {format}=z.object({format:z.enum(['All','PDF','Link']).default('All')}).parse(body);
  if (!['list','borrowers','current','open','sections','report','stockList','stockReview','scan'].includes(action)) await lock(c,s);
  let own:Member|undefined;
  if (!manage&&family(a)) {
    if (!studentId||!(await school.wards(s.institutionId,a,c)).some(x=>x.studentId===studentId&&x.campusId===s.campusId)) deny();
    own={kind:'Student',borrower:studentId};
  } else if (!manage) {
    const staff=await repo.members(c,s,'',undefined,a.accountId);
    if (staff.length===1) own={kind:'Staff',borrower:staff[0].id};
  }
  if (!manage&&!own) access.reserve=false;
  const reader={manage,student:own?.kind==='Student'?own.borrower:undefined,staff:own?.kind==='Staff'?own.borrower:undefined};
  if(action==='scan'){
    const copy=await stock.scan(c,s,z.object({barcode}).parse(body).barcode);
    check(copy,'No matching copy in this campus.');
    const {rules,late,...item}=copy;
    return {item:{...item,estimate:rules?fine(rules,late):0,overdue:late>0,
      waiting:!!await repo.queue(c,s,item.book),canRenew:!!rules&&late<=0&&item.renewals<rules.renewals}};
  }
  if(action==='stockList'){
    const rows=await stock.sessions(c,s,page);
    return {items:rows.slice(0,25),more:rows.length>25};
  }
  if(action==='stockStart'){
    const id=await stock.start(c,s,a.profileId);
    check(id,'Finish the open stock count first.');
    await repo.audit(c,s,a,action,id,{});
    return {id};
  }
  if(['stockReview','stockScan','stockClose'].includes(action)){
    const {id,filter}=z.object({id:uuid,filter:z.enum(['All','Missing','Review']).default('All')}).parse(body);
    const session=await stock.session(c,s,id);
    check(session,'Stock count unavailable.');
    if(action==='stockReview')return {session,...await stock.review(c,s,id,page,filter)};
    check(!session.closed,'Stock count already closed.');
    if(action==='stockScan'){
      const p=z.object({barcode,observed:z.enum(['Found','Damaged'])}).parse(body);
      const item=await stock.mark(c,s,id,a.profileId,p.barcode,p.observed);
      check(item,'Barcode not in the original campus snapshot.');
      await repo.audit(c,s,a,action,id,p);
      return {item};
    }
    z.object({confirmed:z.literal(true)}).parse(body);
    await stock.close(c,s,id,a.profileId);
    await repo.audit(c,s,a,action,id,{});
    return {id};
  }
  if (action==='sections') return {sections:(await sections(c,s)).filter(x=>x.current)};
  if (['resource','hide','open','current','progress','recommend'].includes(action)) return reading(c,s,a,reader,action,body);
  if (action==='report') {
    const rows=await digital.report(c,s,q,page);
    await repo.audit(c,s,a,'report',s.campusId,{page});
    return {items:rows.slice(0,25),more:rows.length>25};
  }
  const rules=await repo.policy(c,s);
  if (action==='list') {
    if (['Copies','Reports'].includes(tab)&&!manage||['Reading','Recommended'].includes(tab)&&!manage&&!reader.student) deny();
    if (!['Catalog','Digital'].includes(tab)&&!manage&&!own) deny();
    const rows=tab==='Reports'?await digital.report(c,s,q,page):
      ['Digital','Reading','Recommended'].includes(tab)?await digital.list(c,s,reader,tab,q,page,tab==='Digital'?format:'All'):
      ['Copies','Catalog'].includes(tab)?await repo.inventory(c,s,tab==='Copies',q,page):await repo.loans(c,s,tab,q,page,own);
    return {items:rows.slice(0,25),more:rows.length>25,rules,access:{...access,loans:manage||!!own,
      reading:manage||!!reader.student,progress:!!reader.student&&a.roleCode==='STUDENT'}};
  }
  if (action==='borrowers') {
    const {studentsOnly}=z.object({studentsOnly:z.boolean().default(false)}).parse(body);
    return {items:await repo.members(c,s,q,undefined,undefined,studentsOnly)};
  }
  let id:string,details:object={};
  if (action==='policy') {
    const p=policy.parse(body);
    await repo.setPolicy(c,s,p);
    id=s.campusId;details={before:rules,after:p};
  } else if (action==='title') {
    const input=z.object({id:uuid.optional(),title:label,author:label,isbn:z.string().trim().max(30).default('')}).parse(body);
    id=await repo.title(c,s,input);
  } else if (action==='copy') {
    const p=z.object({book:uuid,barcode,shelf:label}).parse(body);
    id=await repo.copy(c,s,p.book,p.barcode,p.shelf);
    if(id)await wake(c,s,p.book);
  } else if (action==='status') {
    const p=z.object({id:uuid,status:z.enum(['Active','Lost','Damaged'])}).parse(body);
    const updated=await repo.status(c,s,p.id,p.status);
    if(updated&&p.status==='Active')await wake(c,s,updated.book);
    id=updated?.id;details={status:p.status};
  } else if (action==='reserve'||action==='issue') {
    const {book}=z.object({book:uuid}).parse(body);
    const m=manage?member.parse(body):own;
    if (!m||!(await repo.members(c,s,'',m)).length) deny();
    if (action==='reserve') id=await repo.reserve(c,s,book,m);
    else {
      const next=await repo.queue(c,s,book);
      check(!next||same(next,m),'Issue to the first borrower in the reservation queue.');
      id=await repo.issue(c,s,book,z.object({barcode}).parse(body).barcode,m,rules,next?.id);
      if(next)await wake(c,s,book);
    }
  } else {
    id=z.object({id:uuid}).parse(body).id;
    const row=await repo.loan(c,s,id);
    if (!row||!manage&&(!own||!same(row,own))) deny();
    let charge=0,settlement:string|undefined,note:string|undefined;
    if (action==='cancel') check(row.state==='Waiting','Reservation already closed.');
    else if (action==='settle') {
      check(row.state==='Returned'&&Number(row.fine)>0&&!row.settlement,'No outstanding fine.');
      const p=z.object({settlement:z.enum(['Paid','Waived']),note:label.min(3)}).parse(body);
      settlement=p.settlement;note=p.note;details={settlement,amount:row.fine};
    } else {
      check(row.state==='Issued'&&row.due===z.object({due:z.string().date()}).parse(body).due,'Loan changed. Refresh first.');
      if (action==='renew') {
        check(row.renewals<row.rules.renewals&&row.late<=0,'Renewal limit reached or loan overdue.');
        check(!await repo.queue(c,s,row.book),'Another borrower is waiting.');
        check((await repo.members(c,s,'',row)).length,'Inactive borrower.');
      } else charge=fine(row.rules,row.late);
      details={due:row.due,charge};
    }
    await repo.change(c,s,id,action,charge,settlement,note);
    if(action==='return'||action==='cancel')await wake(c,s,row.book);
  }
  check(id,'Record unavailable or copy currently on loan.');
  await repo.audit(c,s,a,action,id,details);
  return {id};
}
export async function library(token:string,raw:string,body:unknown,receipt?:Receipt) {
  const action=actions.parse(raw);
  const {manage,studentId}=base.parse(body);
  const target=action==='schools'?undefined:z.object({institutionId:uuid}).parse(body).institutionId;
  const s=['schools','options','wards'].includes(action)?undefined:scope.parse(body);
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target,targetCampusId:s?.campusId,
    linkedStudentCampus:target&&!manage?async(a,id)=>(await school.wards(target,a)).some(w=>w.campusId===id):undefined});
  if (!auth.ok) deny();
  const a=auth.access;
  allowed(a,manage,action);
  if (!target) return {schools:await school.schools(a)};
  if (action==='wards') return {wards:await school.wards(target,a)};
  const {campuses}=await school.options(target,a,studentId);
  if (!s) return {campuses};
  if (!campuses.some((x:{id:string})=>x.id===s.campusId)||
      !(await resolveFeatureFlag({featureCode:'LIBRARY_MANAGEMENT',institutionId:target,campusId:s.campusId})).isEnabled) deny();
  return workflowTransaction(receipt,a,c=>circulate(c,s,a,action,body));
}
