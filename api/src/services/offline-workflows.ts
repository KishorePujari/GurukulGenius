import {acknowledgeCircular,submitCircularResponse} from './circulars-service.js';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {marks} from './exam-rules.js';
import {exams} from './exams.js';
import {planning} from './planning.js';
import {transport} from './transport.js';
import {hostel} from './hostel.js';
import {library} from './library.js';
import {facilities} from './facilities.js';
import {assets,observation} from './assets.js';
import {support} from './support.js';
import {governance} from './governance.js';
import {accreditation} from './accreditation.js';
import {distribution} from './distribution.js';
import {Confirmed} from '../repositories/offline-workflows.js';
import {requestStudentLeave} from './attendance-service.js';
import {saveReceipt} from '../repositories/notice-receipts.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {action as homeworkAction,workflow as homeworkWorkflow,upsertSchema} from './homework-workflow.js';
import {upsertHomework} from './homework-service.js';
import {applyStaffLeaveRequest} from './hr-staff-service.js';
import {AccessDenied} from './timetable.js';
import {resolveTenantAccessFromToken} from './tenant-access-service.js';
import {readAlerts} from '../repositories/alerts.js';
import {communicationActions} from './feature-policy.js';

const uuid=z.string().uuid(),day=z.string().date();
const base=z.object({requestId:uuid,campusId:uuid,recorded:z.number().int().positive()}).strict();
const loan={id:uuid,due:day};
const ticket={studentId:uuid.optional(),message:z.string().trim().min(1).max(2500)};
const schedule={owner:uuid,due:day,notes:z.string().trim().max(2000)};
const title=z.string().trim().min(2).max(140),notes=z.string().trim().min(2).max(2000);
const cycle={id:uuid,revision:z.number().int().positive()},percent=z.number().int().min(1).max(100);
import {family,queuedChatFile} from './family.js';
const messageId=z.string().regex(/^[1-9]\d{0,17}$/);
const maxBytes=8*1024*1024;
function fileBytes(url:string){
  const comma=url.indexOf(',');
  if(comma<0||comma>120||!/^data:[\w.+/-]+;base64,$/.test(url.slice(0,comma+1)))return Infinity;
  const encoded=url.slice(comma+1),bytes=Buffer.from(encoded,'base64');
  return bytes.length&&bytes.toString('base64')===encoded?bytes.length:Infinity;
}
const publicationFiles=z.array(z.object({
  fileName:z.string().trim().min(1).max(180).regex(/^[^/\\\x00-\x1f]+$/),
  fileDataUrl:z.string().max(11185000),
  fileType:z.enum(['IMAGE','PDF','GENERAL','VIDEO','AUDIO','DOCUMENT']).optional()
}).strict()).max(8).refine(files=>files.reduce((sum,f)=>sum+fileBytes(f.fileDataUrl),0)<=maxBytes);
const operation=z.discriminatedUnion('op',[
  base.extend({op:z.literal('chat'),studentId:uuid.optional(),room:z.string().max(150),clientId:uuid,text:z.string().trim().min(1).max(3000),
    replyTo:messageId.optional(),file:queuedChatFile.optional()}),
  base.extend({op:z.literal('chatRead'),studentId:uuid.optional(),room:z.string().max(150),ids:z.array(messageId).min(1).max(30)}),
  base.extend({op:z.literal('alertRead'),campusId:uuid.nullable(),studentId:uuid.optional(),
    items:z.array(z.object({threadId:uuid,messageId:uuid.nullable()}).strict()).min(1).max(100)}),
  base.extend({op:z.literal('publishWork'),assignment:upsertSchema.omit({token:true,
    institutionId:true,campusId:true,group:true,status:true})
    .extend({attachments:publicationFiles.optional(),dueAt:z.string().datetime().nullable()}).strict()
    .refine(a=>a.homeworkId?!!a.revision&&!a.sections?.length&&!a.publishAt:a.revision===undefined)}),
  base.extend({op:z.literal('employeeLeave'),leaveType:z.string().trim().min(1).max(40),fromDate:day,toDate:day,
    totalDays:z.number().int().min(1).max(365),reason:z.string().trim().max(500)}),
  base.extend({op:z.literal('homework'),studentId:uuid,homeworkId:uuid,attempt:uuid.nullable(),
    revision:z.number().int().positive(),version:z.string().max(80).nullable(),
    change:z.union([
      z.object({action:z.literal('submit'),answer:z.string().max(6000),file:z.string().max(11185000).refine(url=>fileBytes(url)<=maxBytes).optional(),
        filename:z.string().max(180).optional()}).strict(),
      z.object({action:z.literal('review'),feedback:z.string().max(2000),marks:z.number().nullable(),
        outcome:z.enum(['Reviewed','Completed','Incomplete','Resubmit'])}).strict()
    ])}),
  base.extend({op:z.literal('leave'),studentId:uuid,fromDate:day,toDate:day,reason:z.string().trim().max(800)}),
  base.extend({op:z.literal('cycle'),name:title,framework:title,deadline:day}),
  base.extend({op:z.literal('indicator'),...cycle,name:title,domain:title,owner:uuid,target:percent,weight:percent}),
  base.extend({op:z.literal('assessment'),...cycle,indicator:uuid,score:z.number().int().min(0).max(100),notes,
    improvement:notes.optional(),due:day.optional()}),
  base.extend({op:z.literal('ticket'),...ticket,title:z.string().trim().min(1).max(140),
    department:z.enum(['Academics','Finance','Transport','Facilities','General']),priority:z.enum(['Normal','Urgent'])}),
  base.extend({op:z.literal('respond'),...ticket,id:uuid,revision:z.number().int().nonnegative(),action:z.enum(['reply','escalate','reopen'])}),
  base.extend({op:z.literal('observe'),entry:observation}),
  base.extend({op:z.literal('compliance'),...schedule,kind:z.enum(['Requirement','Affiliation','Statutory document','Inspection']),
    title:z.string().trim().min(2).max(140),authority:z.string().trim().min(2).max(140)}),
  base.extend({op:z.literal('amend'),...schedule,id:uuid,revision:z.number().int().positive(),action:z.enum(['Update','Findings'])}),
  base.extend({op:z.literal('repair'),title:z.string().trim().min(3).max(100),location:z.string().trim().min(3).max(100),
    priority:z.enum(['Normal','Urgent']),details:z.string().trim().min(3).max(500)}),
  base.extend({op:z.literal('progress'),id:uuid,version:z.number().int().positive(),
    state:z.enum(['In progress','Completed']),note:z.string().trim().min(3).max(500)}),
  base.extend({op:z.literal('dispatch'),id:uuid,version:z.number().int().positive(),technician:uuid,due:day}),
  base.extend({op:z.literal('circular'),campusId:uuid.nullable(),circularId:uuid,studentId:uuid.optional(),
    revision:z.number().int().positive(),action:z.enum(['read','ack','SINGLE_SELECT','MULTI_SELECT']),choices:z.array(uuid).max(100)}),
  base.extend({op:z.literal('notice'),studentId:uuid.optional(),campusId:uuid.nullable(),noticeId:uuid,revision:uuid,action:z.enum(['read','acknowledge'])}),
  base.extend({op:z.literal('marks'),yearId:uuid,id:uuid,version:z.number().int().nonnegative(),
    paper:z.number().int().min(0).max(79),values:marks.refine(v=>Object.keys(v).length>0)}),
  base.extend({op:z.literal('lesson'),yearId:uuid,section:uuid,subject:uuid,unit:uuid,teacher:uuid,day,
    period:z.number().int().min(1).max(20),topic:z.string().trim().min(1).max(120),activity:z.string().trim().min(1).max(1500)}),
  base.extend({op:z.literal('ride'),route:uuid,trip:uuid,student:uuid,mark:z.enum(['Boarded','Absent','Alighted'])}),
  base.extend({op:z.literal('roll'),building:uuid,date:day,stay:uuid,slot:z.enum(['Morning','Evening']),status:z.enum(['Present','Absent','Out'])}),
  base.extend({op:z.literal('issue'),book:uuid,barcode:z.string().min(1).max(64),borrower:uuid,kind:z.enum(['Student','Staff'])}),
  base.extend({op:z.literal('return'),...loan}),
  base.extend({op:z.literal('renew'),...loan}),
  base.extend({op:z.literal('handover'),yearId:uuid,id:uuid,version:z.string().regex(/^[0-9a-f]{64}$/),
    lines:z.array(z.object({sku:z.string().min(1).max(40),quantity:z.number().int().min(1).max(1000)}).strict()).min(1).max(30)})
]);
export const workflowBatch=z.object({token:z.string().min(10),requestId:uuid,profileId:uuid,institutionId:uuid,
  role:z.string().min(1).max(80),items:z.array(operation).min(1).max(100)}).strict()
  .refine(b=>new Set(b.items.map(i=>i.requestId)).size===b.items.length);
type Batch=z.infer<typeof workflowBatch>;

// Native JSON encoders can reorder keys, including the student-to-mark map.
export function revision(item:unknown){
  const canonical=JSON.stringify(item,(_,value)=>value && typeof value==='object' && !Array.isArray(value)
    ?Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])):value);
  return createHash('sha256').update(canonical).digest('hex');
}

async function apply(batch:Batch,item:Batch['items'][number],child?:string){
  if(item.op==='notice'||item.op==='circular'||item.op==='alertRead')throw new SetupConflict('Invalid operation');
  const {token,institutionId,profileId,role}=batch;
  const {requestId,campusId,op,recorded,...values}=item;
  const receipt={requestId,profileId,institutionId,campusId,role,recorded,operation:op,
    digest:revision(item)};
  const body={institutionId,campusId,...values};
  if(recorded>Date.now()+60000 || recorded<Date.now()-28800000)throw new SetupConflict('Expired');
  if(op==='chat'||op==='chatRead'){
    await family(token,op==='chat'?'send':'read',body,child);
    return;
  }
  switch(op){
    case 'publishWork':{
      if(role!=='TEACHER'||item.assignment.dueAt&&Date.parse(item.assignment.dueAt)<=Date.now())
        throw new SetupConflict('Check the deadline and teacher access.');
      const result=await upsertHomework({...item.assignment,institutionId,campusId,token,status:'PUBLISHED'},receipt);
      if(!result.ok)throw new SetupConflict('Check assignment and access.');
      return result;
    }
    case 'employeeLeave':{
      const result=await applyStaffLeaveRequest({token,institutionId,leaveType:item.leaveType,fromDate:item.fromDate,
        toDate:item.toDate,totalDays:item.totalDays,reason:item.reason},receipt);
      if(!result.ok)throw new SetupConflict('Check leave access.');
      return result;
    }
    case 'homework':{
      if((item.change.action==='review' && role!=='TEACHER')||
        (item.change.action==='submit'&&!['PARENT','STUDENT'].includes(role)))throw new AccessDenied('Role changed');
      const data=homeworkAction.parse({...item.change,institutionId,campusId,homeworkId:item.homeworkId,
        studentId:item.studentId,attempt:item.attempt});
      return homeworkWorkflow(token,data,{receipt,revision:item.revision,version:item.version});
    }
    case 'leave':{
      if(!['PARENT','STUDENT'].includes(role))throw new AccessDenied('Family access required');
      const result=await requestStudentLeave({token,institutionId,studentId:item.studentId,
        fromDate:item.fromDate,toDate:item.toDate,reason:item.reason},receipt);
      if(!result.ok)throw new SetupConflict('Review leave request');
      return;
    }
    case 'cycle':case 'indicator':case 'assessment':
      return accreditation(token,op==='cycle'?'create':op==='assessment'?'assess':'indicator',body,receipt);
    case 'ticket':case 'respond':
      if(['PARENT','STUDENT'].includes(role)!==!!item.studentId)throw new AccessDenied('Student scope changed');
      return support(token,item.op==='ticket'?'create':item.action,body,receipt);
    case 'observe':return assets(token,'observe',{institutionId,campusId,...item.entry},receipt);
    case 'compliance':case 'amend':return governance(token,op==='amend'?'update':'create',body,receipt);
    case 'repair':return facilities(token,'report',body,receipt);
    case 'progress':return facilities(token,'progress',body,receipt);
    case 'dispatch':return facilities(token,'assign',body,receipt);
    case 'marks':return exams(token,'draft',{...body,mode:'entry'},receipt);
    case 'lesson':return planning(token,'lesson',body,receipt);
    case 'ride':return transport(token,'mark',body,receipt);
    case 'roll':return hostel(token,'mark',body,receipt);
    case 'handover':return distribution(token,'handover',body,receipt);
    default:return library(token,op,{...body,manage:true},receipt);
  }
}

export async function upload(batch:Batch,workspace?:{campusId:string;studentId?:string}){
  const auth=await resolveTenantAccessFromToken({token:batch.token});
  if(!auth.ok)return {status:401,ok:false,error:'Profile unavailable'};
  // Only submitSchoolWork passes a workspace, after verifying campus and ward.
  const a=workspace?{...auth.access,campusId:workspace.campusId}:auth.access;
  if(a.isCompanyRole || a.profileId!==batch.profileId || a.tenantId!==batch.institutionId || a.roleCode!==batch.role ||
     (['PARENT','STUDENT'].includes(a.roleCode)&&batch.items.some(i=>!['chat','chatRead','alertRead','circular','notice','ticket','respond','leave','homework'].includes(i.op))))
    return {status:403,ok:false,error:'Access denied'};
  const accepted:string[]=[],review:string[]=[];
  const reasons:Record<string,string>={};
  for(const item of batch.items){
    try{
      if(item.op==='alertRead'){
        if(item.campusId!==(a.campusId||null)||item.recorded>Date.now()+60000||item.recorded<Date.now()-28800000||
           !communicationActions(a.permissions,a.disabledFeatures).inbox)throw new AccessDenied('Alerts unavailable');
        if(item.studentId!==workspace?.studentId)throw new AccessDenied('Wrong student');
        await readAlerts(workspace?{...a,allowedCampusIds:[workspace.campusId]}:a,item.items,workspace?.studentId);
      }else if(item.op==='circular'){
        if(item.campusId!==(a.campusId||null)||item.recorded>Date.now()+60000||item.recorded<Date.now()-28800000)
          throw new SetupConflict('Expired circular action');
        const args={token:batch.token,institutionId:a.tenantId,circularId:item.circularId,revision:item.revision};
        const result=item.action==='read'||item.action==='ack'
          ?await acknowledgeCircular({...args,studentId:item.studentId,readOnly:item.action==='read'})
          :await submitCircularResponse({...args,studentId:item.studentId,responseMode:item.action,offline:true,
            ...(item.action==='SINGLE_SELECT'?{selectedOptionId:item.choices[0]}:{multiSelectOptionIds:item.choices})});
        if(!result.ok)throw new SetupConflict(result.error);
      }else if(item.op==='notice'){
        if(!a.permissions.some(p=>p==='noticeboard.view'||p==='noticeboard.manage') || a.disabledFeatures.has('DIGITAL_NOTICE_BOARD') ||
           item.campusId!==(a.campusId||null) || item.recorded>Date.now()+60000 || item.recorded<Date.now()-28800000 ||
           !await saveReceipt({...a,roleCodes:[a.roleCode]},a.tenantId,item.noticeId,item.revision,item.action==='acknowledge',item.studentId))
          throw new SetupConflict('Notice changed or expired');
      }else await apply(batch,item,workspace?.studentId);
    }
    catch(error){
      if(error instanceof SetupConflict || error instanceof AccessDenied || error instanceof z.ZodError ||
        (error as {code?:string}).code==='23505'){
        review.push(item.requestId);
        reasons[item.requestId]=error instanceof AccessDenied?'access':
          error instanceof z.ZodError?'invalid':item.recorded<Date.now()-28800000?'expired':'changed';
        continue;
      }
      if(!(error instanceof Confirmed))throw error;
    }
    accepted.push(item.requestId);
  }
  return {status:review.length?409:200,ok:!review.length,accepted,review,reasons};
}
