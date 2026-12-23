import {createHash} from 'node:crypto';
import {z} from 'zod';
import {SetupConflict,transaction} from '../repositories/onboarding.js';
import {lock} from '../repositories/enrollment.js';
import {options} from '../repositories/timetable.js';
import type {Client} from '../repositories/people-import.js';
import * as repo from '../repositories/year-setup.js';
import {AccessDenied} from './timetable.js';
import {canAccessInstitution,resolveFeatureFlag,resolveTenantAccessFromToken,type TenantAccessProfile as Actor} from './tenant-access-service.js';

const uuid=z.string().uuid().toLowerCase();
const base=z.object({institutionId:uuid});
const selection=base.extend({campusId:uuid,source:uuid,target:uuid,teachers:z.boolean(),fees:z.boolean()});
const deny=():never=>{throw new AccessDenied('Year setup unavailable for this profile or campus.');};
const canFees=(a:Actor)=>a.permissions.includes('fees.plan.manage')&&!a.disabledFeatures.has('FEES_MANAGEMENT');

export function authorize(a:Actor,institution:string,s?:repo.Selection){
  if(!canAccessInstitution(a,institution)||['PARENT','STUDENT'].includes(a.roleCode)||
    !a.permissions.includes('academics.manage')||a.disabledFeatures.has('ACADEMICS_MANAGEMENT')||
    (s&&(!a.allowedCampusIds.includes(s.campusId)||s.institutionId!==institution||(s.fees&&!canFees(a))))) deny();
}

export async function setup(c:Client,a:Actor,s:repo.Selection,id?:string){
  authorize(a,s.institutionId,s);
  await lock(c,s);
  const saved=await repo.prior(c,a,s,id);
  if(saved?.committed_at){
    if(id===saved.id&&saved.actor_id===a.profileId&&saved.summary.source===s.source&&
      saved.summary.fees===s.fees&&saved.summary.teachers===s.teachers)return {id,completed:true};
    throw new SetupConflict('Setup already completed for this campus and year.');
  }
  if(id&&(!saved||saved.expired))throw new SetupConflict('Preview unavailable or expired. Preview again.');
  const data=await repo.snapshot(c,s);
  const {years,classes,sections,subjects,assignments,plans}=data;
  const [from,to]=years;
  if(from?.id!==s.source||to?.id!==s.target||!from.finish||!to.start||!to.finish||to.start<=from.finish)
    throw new SetupConflict('Choose a later, non-overlapping active year.');
  if(!classes.length)throw new SetupConflict('No active classes in the source year.');
  const conflict=classes.find(x=>x.conflict);
  if(conflict)throw new SetupConflict(conflict.course_name+': destination already configured or capacity differs.');
  const courses=new Map(sections.map(x=>[x.id,x.offering]));
  const byCourse=new Map(classes.map(x=>[x.id,x.course_id]));
  const mapped=new Set(subjects.map(x=>x.course_id+':'+x.id));
  if(assignments.some(x=>!x.eligible||(x.subject&&!mapped.has(byCourse.get(courses.get(x.section)??'')+':'+x.subject))))
    throw new SetupConflict('Ineligible teacher, role or subject. Review source assignments or clear Copy teachers.');
  if(plans.some(p=>p.remind_days)&&!a.permissions.includes('fees.reminder.manage'))
    throw new SetupConflict('These plans require fee reminder management permission.');
  const parents=new Set(plans.filter(p=>!p.parent_id).map(p=>p.id));
  const dates=new Set<string>();
  for(const p of plans){
    if(p.conflict||!p.due||p.due<to.start||p.due>to.finish||
       (p.parent_id&&(!parents.has(p.parent_id)||dates.has(p.parent_id+p.due))))
      throw new SetupConflict(p.name+': check destination plan names and due dates.');
    if(p.parent_id)dates.add(p.parent_id+p.due);
  }
  const fingerprint=createHash('sha256').update(JSON.stringify([s,data])).digest('hex');
  if(id){
    if(saved.fingerprint!==fingerprint)throw new SetupConflict('Setup changed. Preview again.');
    await repo.copy(c,a,s,data);
  }
  const summary={...s,from:from.display_name,to:to.display_name,
    classes:classes.map(o=>({name:o.course_name,sections:sections.filter(x=>x.offering===o.id).map(x=>x.section_name),
      subjects:subjects.filter(x=>x.course_id===o.course_id).map(x=>x.subject_name)})),
    staff:new Set(assignments.map(x=>x.staff_id)).size,sections:sections.length,
    plans:plans.map(p=>({name:p.name,due:p.due}))};
  return {id:await repo.record(c,a,s,fingerprint,summary,id),completed:!!id,summary};
}

export async function yearSetup(token:string,action:string,body:unknown){
  const op=z.enum(['options','preview','confirm']).parse(action);
  const {institutionId}=base.parse(body);
  const s=op==='options'?undefined:selection.parse(body);
  const id=op==='confirm'?z.object({id:uuid,confirmed:z.literal(true)}).parse(body).id:undefined;
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:institutionId,targetCampusId:s?.campusId});
  if(!auth.ok)return deny();
  const a=auth.access;
  authorize(a,institutionId,s);
  const opts=await options(institutionId,a);
  const enabled=async(featureCode:string)=>(await resolveFeatureFlag({institutionId,campusId:s?.campusId,featureCode})).isEnabled;
  if(!await enabled('ACADEMICS_MANAGEMENT'))return deny();
  if(!s)return {...opts,fees:canFees(a)&&await enabled('FEES_MANAGEMENT')};
  if(!opts.campuses.some((x:{id:string})=>x.id===s.campusId)||(s.fees&&!await enabled('FEES_MANAGEMENT')))return deny();
  return transaction(c=>setup(c,a,s,id));
}
