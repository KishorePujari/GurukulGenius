import {z} from 'zod';
import {env} from '../config.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {workflowTransaction,type Receipt} from '../repositories/offline-workflows.js';
import {AccessDenied} from './timetable.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import type {Client} from '../repositories/people-import.js';
import * as school from '../repositories/timetable.js';
import * as repo from '../repositories/support.js';

const uuid=z.string().uuid().transform(v=>v.toLowerCase());
const actions=z.enum(['schools','wards','options','list','detail','create','claim','route','reply','resolve','reopen','escalate','rate']);
const departments=z.enum(['Academics','Finance','Transport','Facilities','General']);
const message=z.string().trim().min(1).max(2500);
const form=z.object({title:message.max(140),department:departments,priority:z.enum(['Normal','Urgent']),message});
const filter=z.object({page:z.number().int().min(0).max(100000).default(0),
  view:z.enum(['Mine','Queue','Escalated']).default('Mine'),
  status:z.enum(['All','Open','In progress','Resolved','Closed']).default('All')});
function deny():never{throw new AccessDenied('Support ticket unavailable for this profile.');}
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw new SetupConflict(msg);}
export function rights(a:Actor){
  const has=(code:string)=>a.permissions.includes('support.'+code);
  if(!has('ticket.view')||a.disabledFeatures.has('SUPPORT_TICKETING'))deny();
  const family=['PARENT','STUDENT'].includes(a.roleCode);
  const manage=!family&&has('ticket.manage');
  const queues=departments.options.filter(d=>!family&&(manage||has('queue.'+d.toLowerCase())));
  return {family,manage,queues,create:has('create'),reply:has('update')};
}
type Ticket={own:boolean;assigned:boolean;claimed:boolean;state:string;elevated:boolean;department:string};
export function controls(t:Ticket,x:ReturnType<typeof rights>){
  if(t.state==='Closed')return [];
  if(t.state==='Resolved')return t.own?['reopen','rate']:[];
  const ops:string[]=[];
  const agent=!t.own&&x.queues.some(q=>q===t.department);
  if(!agent&&!t.own)return ops;
  if(x.reply)ops.push('reply');
  if(!t.elevated)ops.push('escalate');
  if(agent&&(!t.assigned||x.manage)&&!t.claimed)ops.push('claim');
  if(agent&&(t.claimed||x.manage))ops.push('route','resolve');
  return ops;
}
export async function execute(c:Client,s:repo.Scope,a:Actor,raw:string,body:unknown){
  const action=actions.parse(raw),x=rights(a);
  if(x.family&&(!s.student||!(await school.wards(s.institutionId,a,c)).some(w=>w.studentId===s.student&&w.campusId===s.campusId)))deny();
  if(!x.family&&s.student)deny();
  check(env.STUDENT_PII_SECRET.trim().length>=32,'Configure student data protection before using support.');
  const demo=await repo.readOnly(c,s);
  if(action==='list'){
    const p=filter.parse(body);
    if(p.view!=='Mine'&&!x.queues.length)deny();
    const data=await repo.list(c,s,a,x.queues,p.view,p.status,p.page);
    return {...data,access:x,departments:departments.options,demo};
  }
  check(!demo||action==='detail','Demo mode: ticket changes are disabled.');
  if(action==='create'){
    if(!x.create)deny();
    const p=form.parse(body);
    const id=await repo.create(c,s,a,p);
    await repo.log(c,s,a,id,action,0,p.message);
    return {id};
  }
  const {id}=z.object({id:uuid}).parse(body);
  const ticket=await repo.ticket(c,s,a,x.queues,id,action!=='detail');
  if(!ticket)deny();
  const allowed=controls(ticket,x);
  if(action==='detail'){
    await repo.log(c,s,a,id,action);
    return {ticket,controls:demo?[]:allowed,history:await repo.history(c,s,id)};
  }
  const p=z.object({revision:z.number().int().nonnegative(),message:z.string().trim().max(2500).default(''),
    department:departments.optional(),rating:z.number().int().min(1).max(5).optional()}).parse(body);
  check(ticket.revision===p.revision,'Ticket changed. Reopen it to see the latest response.');
  if(!allowed.includes(action))deny();
  if(action!=='claim'&&action!=='rate')check(p.message,'Add a message explaining this update.');
  if(action==='rate')check(p.rating,'Choose a satisfaction rating.');
  if(action==='route')check(p.department&&p.department!==ticket.department,'Choose another department.');
  const revision=await repo.change(c,s,a,id,action,{department:action==='route'?p.department:undefined,
    rating:action==='rate'?p.rating:undefined});
  const prefix=action==='route'?ticket.department+' to '+p.department+': ':action==='rate'?p.rating+' / 5. ':'';
  await repo.log(c,s,a,id,action,revision,prefix+p.message);
  return {id,revision};
}

export async function support(token:string,raw:string,body:unknown,receipt?:Receipt){
  const action=actions.parse(raw);
  const target=action==='schools'?undefined:z.object({institutionId:uuid}).parse(body).institutionId;
  const campus=!target||action==='options'||action==='wards'?undefined:z.object({campusId:uuid}).parse(body).campusId;
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target,targetCampusId:campus,
    linkedStudentCampus:target?async(a,id)=>(await school.wards(target,a)).some(w=>w.campusId===id):undefined});
  if(!auth.ok)deny();
  const a=auth.access,x=rights(a);
  if(!target)return {schools:await school.schools(a),family:x.family};
  if(action==='wards')return {wards:await school.wards(target,a)};
  const student=x.family?z.object({studentId:uuid}).parse(body).studentId:undefined;
  const options=await school.options(target,a,student);
  if(!campus)return {campuses:options.campuses};
  const s={institutionId:target,campusId:campus,student};
  if(!options.campuses.some((r:{id:string})=>r.id===campus)||
    !(await resolveFeatureFlag({...s,featureCode:'SUPPORT_TICKETING'})).isEnabled)deny();
  if(receipt&&(receipt.institutionId!==target||receipt.campusId!==campus||
    !['create','reply','escalate','reopen'].includes(action)))deny();
  // Families need a live ward link, not campus-wide staff access. execute checks it again in the transaction.
  if(receipt&&x.family){
    if(!(await school.wards(target,a)).some(w=>w.studentId===student&&w.campusId===campus))deny();
    return workflowTransaction(receipt,{...a,campusId:campus,allowedCampusIds:[campus]},c=>execute(c,s,a,action,body));
  }
  return workflowTransaction(receipt,a,c=>execute(c,s,a,action,body));
}
