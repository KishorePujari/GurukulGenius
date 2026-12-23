import {z} from 'zod';
import {createHash} from 'node:crypto';
import {env} from '../config.js';
import type {Client} from '../repositories/people-import.js';
import type {TenantAccessProfile as Actor} from './tenant-access-service.js';
import * as school from '../repositories/timetable.js';
import {plans} from '../repositories/interventions.js';
import {audit} from '../repositories/planning.js';
import {lock} from '../repositories/enrollment.js';
import {SetupConflict} from '../repositories/onboarding.js';
import * as repo from '../repositories/student-support.js';
import {AccessDenied} from './timetable.js';

const uuid=z.string().uuid();
const query=z.object({filter:z.enum(['All','Open','Unassigned','Overdue','Escalated','Reviewed','Achieved']).default('Open'),
  page:z.number().int().min(1).max(100000).default(1)});
const command=z.object({id:uuid,version:z.number().int().positive(),note:z.string().trim().min(1).max(1000),
  operation:z.enum(['assign','schedule','followup','escalate','clear']),owner:uuid.optional(),due:z.string().date().optional()});
function deny():never{throw new AccessDenied('Student support case unavailable.');}
function check(value:unknown,message:string):asserts value{if(!value)throw new SetupConflict(message);}

export function allocate(staff:Awaited<ReturnType<typeof repo.workload>>,cases:Awaited<ReturnType<typeof repo.unassigned>>){
  const loads=staff.map(x=>({...x}));
  check(loads.length,'No eligible campus counsellors.');
  return cases.map(row=>{
    loads.sort((a,b)=>a.total-b.total||a.overdue-b.overdue||a.id.localeCompare(b.id));
    const owner=loads[0];
    owner.total++;
    return {...row,owner:owner.id,counsellor:owner.name};
  });
}

export async function studentSupport(c:Client,s:school.Scope,a:Actor,manage:boolean,action:string,body:unknown){
  if(['STUDENT','PARENT'].includes(a.roleCode))deny();
  if(action==='balance'&&!manage)deny();
  if(action==='coordinate'||action==='balance')await lock(c,s);
  const owners=manage?null:(await repo.counsellors(c,s,a.profileId)).map(x=>x.id);
  if(owners&&!owners.length)deny();
  const key=env.STUDENT_PII_SECRET;
  check(key.trim().length>=32,'Configure student data protection before opening support cases.');
  const year=await school.load(c,s);
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  if(action==='balance'){
    const {due,confirm}=z.object({due:z.string().date(),confirm:z.string().regex(/^[a-f0-9]{64}$/).optional()}).parse(body);
    check(due>=today&&due>=year.start&&due<=year.end,'Choose a future or current follow-up date in this year.');
    const staff=await repo.workload(c,s,today);
    const assignments=allocate(staff,await repo.unassigned(c,s));
    check(assignments.length,'No unassigned cases remaining.');
    const fingerprint=createHash('sha256').update(JSON.stringify([a.profileId,s,due,staff,assignments])).digest('hex');
    if(!confirm){
      await repo.auditBoard(c,s,a);
      return {assignments,fingerprint};
    }
    check(confirm===fingerprint,'Workload changed. Preview again.');
    for(const row of assignments){
      check(await repo.update(c,s,a,key,{...row,due,operation:'assign',note:'Assigned by campus workload balancing.'}),
        'Assignment changed. Preview again.');
      await audit(c,{...s,section:row.section,subject:row.subject},a,'support_balance',row.id);
    }
    return {assigned:assignments.length};
  }
  if(action==='supportBoard'){
    const {filter,page}=query.parse(body);
    const board=await repo.board(c,s,owners,today,filter,page,key);
    await repo.auditBoard(c,s,a);
    return {board,manage,today,end:year.end,workload:manage?await repo.workload(c,s,today):[]};
  }
  const {id}=z.object({id:uuid}).parse(body);
  const row=await repo.find(c,s,owners,id);
  if(!row)deny();
  const ctx={...s,section:row.section,subject:row.subject,student:row.student};
  if(action==='supportCase'){
    const [plan]=await plans(c,ctx,key,id);
    await audit(c,ctx,a,'support_read',id);
    return {plan,name:row.name,owner:row.counsellor,next:row.next_followup,escalated:!!row.escalated_at,
      history:await repo.history(c,s,id,key),counsellors:manage?await repo.counsellors(c,s):[]};
  }
  const p=command.parse(body);
  check(!row.closed_at&&p.version===row.version,'Case changed or closed. Refresh first.');
  if(!manage&&['assign','clear'].includes(p.operation))deny();
  if(p.operation==='assign'){
    check(p.owner&&(await repo.counsellors(c,s)).some(x=>x.id===p.owner),'Select an active campus counsellor.');
  }else check(!p.owner,'Use assignment to change counsellor.');
  if(p.operation==='assign'||p.operation==='schedule')check(p.due,'Choose a follow-up date.');
  if(p.operation==='schedule')check(row.counsellor,'Assign a counsellor first.');
  if(p.operation==='followup')check(row.next_followup,'Schedule a follow-up first.');
  if(p.operation==='escalate')check(!row.escalated_at,'Already escalated.');
  if(p.operation==='clear')check(row.escalated_at,'No escalation to clear.');
  if(p.due)check(!['clear','escalate'].includes(p.operation)&&p.due>=today&&p.due>=year.start&&p.due<=year.end,
    'Choose today or a future date inside the academic year.');
  check(await repo.update(c,s,a,key,p),'Case changed. Refresh first.');
  await audit(c,ctx,a,'support_'+p.operation,id);
  return {id};
}
