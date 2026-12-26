import {z} from 'zod';
import {SetupConflict} from '../repositories/onboarding.js';
import type {Client} from '../repositories/people-import.js';
import * as records from '../repositories/enrollment.js';
import * as repo from '../repositories/student-transfers.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import {AccessDenied} from './timetable.js';
import {automatic} from './student-documents.js';
import {wake} from '../repositories/admissions-crm.js';
import {registrationBoards} from '../repositories/registration-answers.js';

const uuid=z.string().uuid();
const reason=z.string().trim().min(3).max(200);
const review=z.object({id:uuid});
const command=z.discriminatedUnion('operation',[
  z.object({operation:z.literal('list'),page:z.number().int().min(1).max(100000).default(1)}),
  z.object({operation:z.literal('request'),id:uuid,revision:z.string(),destination:uuid,reason}),
  review.extend({operation:z.literal('cancel')}),
  review.extend({operation:z.literal('reject'),reason}),
  review.extend({operation:z.literal('preview')}),
  review.extend({operation:z.literal('approve'),section:uuid,roll:z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9./_-]{0,39}$/),
    dues:z.number().int().nonnegative(),available:z.number().int().nonnegative()})
]);
function deny():never{throw new AccessDenied('Campus transfer unavailable for this account.');}
export function transferRights(a:Actor){
  const school=a.roleCode==='SUPER_ADMIN';
  return {requestTransfer:(school||a.roleCode==='CAMPUS_ADMIN')&&a.permissions.includes('students.transfer'),
    reviewTransfer:school&&a.permissions.includes('students.transfer.approve')};
}

export async function transfer(c:Client,a:Actor,s:records.Scope,body:unknown,token:string){
  const rights=transferRights(a);
  if(a.tenantId!==s.institutionId||!a.allowedCampusIds.includes(s.campusId)||!(rights.requestTransfer||rights.reviewTransfer))deny();
  const input=command.parse(body);
  if(input.operation==='list'){
    const rows=await repo.queue(c,s,input.page);
    return {destinations:rights.requestTransfer?await repo.destinations(c,s):[],more:rows.length>25,
      requests:rows.slice(0,25).map(({requester,...row})=>({...row,mine:requester===a.accountId}))};
  }
  await records.lock(c,s);
  if(input.operation==='request'){
    if(!rights.requestTransfer||!(await repo.destinations(c,s)).some(d=>d.id===input.destination))deny();
    const old=await records.student(c,s,input.id);
    if(!old)deny();
    if(!old.active||!old.enrollment||old.revision!==input.revision)throw new SetupConflict('Refresh and select an active enrollment.');
    const id=await repo.insert(c,s,input.id,input.destination,input.reason,a.profileId,old);
    await records.audit(c,s,a,'transfer_requested',id);
    return {id};
  }
  const row=await repo.pending(c,s,input.id);
  if(!row)throw new SetupConflict('Request no longer pending. Refresh the list.');
  const mine=row.requester===a.accountId;
  if(input.operation==='cancel'||input.operation==='reject'){
    const cancel=input.operation==='cancel';
    if(cancel?(!mine||!rights.requestTransfer):(mine||!rights.reviewTransfer))deny();
    const state=cancel?'Cancelled':'Rejected';
    await repo.decide(c,s,input.id,a.profileId,state,input.operation==='reject'?input.reason:'Withdrawn by requester');
    await records.audit(c,s,a,'transfer_'+state,input.id);
    return {state};
  }
  if(mine||!rights.reviewTransfer||!a.allowedCampusIds.includes(row.destination))deny();
  const dest={institutionId:s.institutionId,campusId:row.destination};
  const other=await resolveTenantAccessFromToken({token,targetInstitutionId:s.institutionId,targetCampusId:dest.campusId});
  if(!other.ok||other.access.profileId!==a.profileId||!transferRights(other.access).reviewTransfer||!other.access.permissions.includes('students.promote')||
     !(await resolveFeatureFlag({...dest,featureCode:'STUDENT_MANAGEMENT'})).isEnabled)deny();
  await records.lock(c,dest);
  const old=await records.student(c,s,row.student);
  if(!old?.active||!old.enrollment||['revision','enrollment','courseId','year','section','offering','roll','boardId'].some(k=>old[k]!==row.snapshot[k]))
    throw new SetupConflict('Enrollment changed. Reject or cancel this request and submit a new one.');
  if(old.boardId&&!(await registrationBoards(c,s.institutionId,dest.campusId)).rows.some((b:{id:string})=>b.id===old.boardId))
    throw new SetupConflict('The receiving campus does not offer this board.');
  const options=(await records.sections(c,dest,true)).filter(t=>t.year===old.year&&t.courseId===old.courseId&&
    (t.seats===null||t.used<t.seats));
  if(!options.length)throw new SetupConflict('No matching class with space in this academic year.');
  const amounts=await repo.balances(c,s,row.student,old.year);
  const {dues,available}=amounts;
  if((dues||available)&&[a,other.access].some(p=>p.disabledFeatures.has('FEES_MANAGEMENT')||
      (dues&&!p.permissions.includes('fees.plan.manage'))||(available&&!p.permissions.includes('fees.credit.manage'))))deny();
  if(input.operation==='preview')return {sections:options,dues,available};
  if(input.dues!==dues||input.available!==available)throw new SetupConflict('Fee balance changed. Review again.');
  const t=options.find(x=>x.id===input.section);
  if(!t)throw new SetupConflict('Placement no longer available.');
  const next={course:t.course,label:t.label,term:t.term,section:t.classOnly?null:t.id,offering:t.offering,roll:input.roll};
  await repo.carry(c,s,input.id,dest.campusId,row.student,old.year,a.profileId,amounts);
  await records.place(c,s,row.student,a,true,dest.campusId,t,input.roll);
  await repo.decide(c,s,input.id,a.profileId,'Approved','',next,dues,available);
  const details={snapshot:row.snapshot,next,transfer:input.id};
  await records.event(c,s,row.student,a,'Transferred',details);
  await records.event(c,dest,row.student,a,'Received',details);
  await records.audit(c,s,a,'transfer_approved',input.id);
  await records.audit(c,dest,a,'transfer_received',input.id);
  await automatic(c,dest,a,row.student,'placement');
  if(old.section||old.offering)await wake(c,s,old.section||old.offering);
  return {state:'Approved'};
}
