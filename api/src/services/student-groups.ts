import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {Client} from '../repositories/people-import.js';
import type {Scope} from '../repositories/timetable.js';
import type {TenantAccessProfile as Actor} from './tenant-access-service.js';
import {audit,enrollment} from '../repositories/lms.js';
import {roster} from '../repositories/portfolio.js';
import * as repo from '../repositories/student-groups.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {AccessDenied} from './timetable.js';

export const actions=['groups','groupCreate','groupMember','groupPoints','contestCreate','contestScore'] as const;
export function rights(a:Actor){
  if(!a.permissions.includes('lms.groups.view'))return null;
  return {manage:!['PARENT','STUDENT'].includes(a.roleCode)&&a.permissions.includes('lms.groups.manage')};
}
const uuid=z.string().uuid().transform(v=>v.toLowerCase());
const name=z.string().trim().min(1).max(100);
const group=z.object({name,kind:z.enum(['House','Club','Council']),description:z.string().trim().max(400).default('')});
const member=z.object({id:uuid,student:uuid,version:uuid.nullable(),leadership:z.string().trim().max(80).default(''),remove:z.boolean()});
const adjustment=z.object({id:uuid,request:uuid,delta:z.number().int().min(-10000).max(10000).refine(n=>n!==0),reason:name});
export const contest=z.object({title:name,day:z.string().date(),houses:z.array(uuid).min(2).max(50)
  .refine(ids=>new Set(ids).size===ids.length,'Select distinct houses.')});
const result=z.object({id:uuid,revision:z.number().int().nonnegative(),scores:z.array(z.number().int().min(0).max(10000)).min(2).max(50)});
function deny():never{throw new AccessDenied('Student group unavailable for this profile.');}
function check(ok:unknown,message:string):asserts ok{if(!ok)throw new SetupConflict(message);}
type Membership={student:string;kind:string;id:string;version:string};
export async function execute(c:Client,s:Scope & {section:string;subject:string},a:Actor,action:string,body:unknown,
  child:string|undefined,year:{start:string;end:string},today:string){
  const x=rights(a);
  if(!x||action!=='groups'&&!x.manage)deny();
  async function saved(id:string){
    await audit(c,s,a,action,id);
    return {id};
  }
  if(action==='groups'){
    const students=x.manage?await roster(c,s):[];
    const ids=child?[child]:students.map((r:{id:string})=>r.id);
    const members=ids.length?await repo.members(c,s,ids):[];
    if(x.manage)await audit(c,s,a,action,s.section);
    return {groups:await repo.groups(c,s),students,members,contests:await repo.contests(c,s),
      ledger:x.manage?await repo.ledger(c,s):[],today};
  }
  if(action==='groupCreate'){
    const id=await repo.create(c,s,group.parse(body));
    check(id,'That group name is already used this year.');
    return saved(id);
  }
  if(action==='groupMember'){
    const p=member.parse(body);
    if(!await enrollment(c,s,p.student,true))deny();
    const [target]=await repo.find(c,s,[p.id]);
    if(!target)deny();
    const previous=(await repo.members(c,s,[p.student])).find((m:Membership)=>
      target.kind==='House'?m.kind==='House':m.id===p.id);
    check((previous?.version??null)===p.version&&(!p.remove||previous?.id===p.id),'Membership changed. Refresh first.');
    await repo.membership(c,s,p.student,previous?.id,p.id,target.kind,p.leadership,p.remove);
    await audit(c,s,a,p.remove?'groupRemove':'groupMember',p.student);
    return {id:p.id};
  }
  if(action==='groupPoints'){
    const p=adjustment.parse(body);
    if((await repo.find(c,s,[p.id]))[0]?.kind!=='House')deny();
    check(await repo.points(c,s,a.profileId,p.id,p.delta,p.reason,p.request),'Points already recorded.');
    return saved(p.id);
  }
  if(action==='contestCreate'){
    const p=contest.parse(body);
    check(p.day>=year.start&&p.day<=year.end,'Choose a date in the academic year.');
    const groups=await repo.find(c,s,p.houses);
    if(groups.length!==p.houses.length||groups.some((r:{kind:string})=>r.kind!=='House'))deny();
    const id=await repo.schedule(c,s,p);
    check(id,'Competition already scheduled on this date.');
    return saved(id);
  }
  if(action!=='contestScore')deny();
  const p=result.parse(body);
  const [match]=await repo.contests(c,s,p.id);
  if(!match)deny();
  check(match.day<=today,'Record results on or after competition day.');
  check(match.revision===p.revision&&match.houses.length===p.scores.length,'Refresh and score every participating house.');
  const request=randomUUID();
  for(const [index,score] of p.scores.entries()){
    const delta=score-(match.scores?.[index]??0);
    if(delta)await repo.points(c,s,a.profileId,match.houses[index],delta,match.title,request,p.id);
  }
  await repo.score(c,s,p.id,p.scores);
  return saved(p.id);
}
