import {z} from 'zod';
import type {Client} from '../repositories/people-import.js';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {AccessDenied} from './timetable.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import * as school from '../repositories/timetable.js';
import * as repo from '../repositories/alumni.js';
import {list} from '../repositories/career-lists.js';
import {readOnly} from '../repositories/support.js';
import {env} from '../config.js';

const actions=z.enum(['schools','options','list','register','visibility','verify','request','respond','publish','close','apply','advance','milestone']);
const uuid=z.string().uuid().transform(v=>v.toLowerCase());
const text=z.string().trim().min(1).max(1200);
const safe=text.max(100).refine(v=>!/@|https?:|www\.|(?:\d[ .()-]*){7}/i.test(v),'Do not include contact details.');
const preferences=z.object({listed:z.boolean(),mentor:z.boolean()});
const views=z.enum(['Opportunities','Applications','Directory','Reviews','Network','Timeline']);
const posting=z.object({kind:z.enum(['Guidance','Internship','Placement']),title:text.max(140),
  organization:text.max(120),deadline:z.string().date(),description:text.max(4000)});
function deny():never{throw new AccessDenied('Career record unavailable for this profile.');}
function check(ok:unknown,message='Record changed or unavailable. Refresh first.'):asserts ok{if(!ok)throw new SetupConflict(message);}
export function rights(a:Actor){
  if(a.disabledFeatures.has('ALUMNI')||!a.permissions.includes('alumni.view')||a.roleCode==='PARENT')deny();
  const learner=['STUDENT','ALUMNI_USER'].includes(a.roleCode);
  return {learner,manage:!learner&&a.permissions.includes('alumni.manage')};
}
export function transitions(state:string,manage:boolean):string[]{
  if(state==='Applied')return manage?['Shortlisted','Rejected']:['Withdrawn'];
  if(state==='Shortlisted')return manage?['Offered','Rejected']:['Withdrawn'];
  if(state==='Offered'&&!manage)return ['Accepted','Declined'];
  return [];
}
export async function execute(c:Client,scope:repo.Scope,a:Actor,raw:string,body:unknown){
  const action=actions.parse(raw),{learner,manage}=rights(a);
  const account=a.accountId;
  const matches=learner?(await repo.identities(scope.institutionId,account,c)).filter(r=>r.campus===scope.campusId):[];
  if(learner&&(matches.length!==1||scope.institutionId!==a.tenantId))deny();
  const person=matches[0],s={...scope,account,student:person?.student,manage};
  const member=learner?await repo.member(c,s):undefined;
  const graduate=!!person?.graduate,approved=graduate&&member?.state==='Approved';
  const demo=await readOnly(c,scope);
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  check(env.STUDENT_PII_SECRET.trim().length>=32,'Configure student data protection before using Careers.');
  async function saved(id:string){
    check(id);
    await repo.audit(c,s,a,action,id);
    return {id};
  }
  if(action==='list'){
    const {view,page,search}=z.object({view:views.default('Opportunities'),page:z.number().int().min(0).max(100000).default(0),
      search:z.string().trim().max(100).default('')}).parse(body);
    if(view==='Reviews'&&!manage||view==='Timeline'&&!learner||!learner&&!manage&&!['Directory','Opportunities'].includes(view))deny();
    const rows=await list(c,s,view,search,page);
    await repo.audit(c,s,a,view,a.profileId);
    const giving=approved&&a.permissions.includes('giving.view')&&!a.disabledFeatures.has('GIVING');
    return {learner,manage,graduate,member,approved,giving,demo,today,more:rows.length>20,rows:rows.slice(0,20)};
  }
  check(!demo,'Demo mode is read only.');
  if(action==='register'||action==='visibility'){
    if(!graduate)deny();
    const prefs=preferences.parse(body);
    check(!prefs.mentor||prefs.listed,'List your profile to offer mentoring.');
    if(action==='visibility')return saved(await repo.visibility(c,s,prefs.listed,prefs.mentor));
    const p=z.object({batch:z.number().int().min(1900).max(Number(today.slice(0,4))),profession:safe}).parse(body);
    return saved(await repo.register(c,s,{...p,...prefs}));
  }
  if(action==='publish'){
    if(!manage)deny();
    const p=posting.parse(body);
    check(p.deadline>=today,'Choose today or a later deadline.');
    return saved(await repo.publish(c,s,p));
  }
  if(action==='milestone'){
    if(!learner)deny();
    const {day,...details}=z.object({day:z.string().date(),kind:z.enum(['Education','Training','Internship','Employment','Promotion','Other']),
      title:text.max(140),organization:text.max(120),notes:text}).parse(body);
    check(day<=today,'Choose today or an earlier date.');
    return saved(await repo.milestone(c,s,day,details));
  }
  const {id}=z.object({id:uuid}).parse(body);
  if(action==='verify'||action==='close'){
    if(!manage)deny();
    if(action==='verify')check(await repo.verify(c,s,id,z.object({state:z.enum(['Approved','Rejected'])}).parse(body).state));
    else check(await repo.close(c,s,id));
    return saved(id);
  }
  if(action==='request'){
    if(!learner)deny();
    const {kind,question}=z.object({kind:z.enum(['Mentorship','Connection']),question:text.optional()}).parse(body);
    if(kind==='Connection'&&(!approved||!member.listed))deny();
    if(kind==='Mentorship')check(question,'Ask a career question.');
    const created=await repo.request(c,s,id,kind,kind==='Connection'?'':question!);
    check(created,'Request already active or profile unavailable.');
    return saved(created);
  }
  if(action==='respond'){
    const row=await repo.exchange(c,s,id);
    if(!row)deny();
    const {state,answer}=z.object({state:z.enum(['Invited','Moderation','Answered','Connected','Declined','Ended']),answer:text.optional()}).parse(body);
    if(manage&&!row.involved&&['Review','Moderation'].includes(row.state)){
      check(state==='Declined'||state===(row.state==='Review'?'Invited':'Answered'));
    }else if(row.recipient&&approved&&row.state==='Invited'){
      check(state==='Declined'||state===(row.kind==='Connection'?'Connected':'Moderation'));
      if(state==='Moderation')check(answer,'Enter your guidance.');
    }else if((row.mine||row.recipient)&&row.state==='Connected')check(state==='Ended');
    else deny();
    await repo.respond(c,s,id,state,state==='Moderation'?answer:undefined);
    return saved(id);
  }
  if(action==='apply'){
    if(!learner)deny();
    const created=await repo.apply(c,s,id,z.object({statement:text}).parse(body).statement);
    check(created,'Application already submitted or posting closed.');
    return saved(created);
  }
  if(action!=='advance'||(!learner&&!manage))deny();
  const {from,to}=z.object({from:text.max(20),to:text.max(20)}).parse(body);
  if(!transitions(from,manage).includes(to))deny();
  const post=await repo.advance(c,s,id,from,to);
  check(post);
  if(to==='Accepted')await repo.milestone(c,s,today,{...post,notes:'Offer accepted through Careers.'});
  return saved(id);
}
export async function alumni(token:string,raw:string,body:unknown){
  const action=actions.parse(raw);
  const target=action==='schools'?undefined:z.object({institutionId:uuid}).parse(body).institutionId;
  const campus=!target||action==='options'?undefined:z.object({campusId:uuid}).parse(body).campusId;
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target,targetCampusId:campus,
    linkedStudentCampus:target?async(a,id)=>a.roleCode==='STUDENT'&&(await repo.identities(target,a.accountId)).some(r=>r.campus===id):undefined});
  if(!auth.ok)deny();
  const a=auth.access,x=rights(a);
  if(!target)return {schools:await school.schools(a)};
  const campuses=x.learner?(await repo.identities(target,a.accountId)).map(r=>({id:r.campus,name:r.campus_name})):
    (await school.options(target,a)).campuses;
  if(!campus)return {campuses};
  const scope={institutionId:target,campusId:campus};
  if(!campuses.some((r:{id:string})=>r.id===campus)||!(await resolveFeatureFlag({...scope,featureCode:'ALUMNI'})).isEnabled)deny();
  return transaction(c=>execute(c,scope,a,action,body));
}
