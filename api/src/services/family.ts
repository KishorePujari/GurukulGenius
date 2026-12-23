import {z} from 'zod';
import {env} from '../config.js';
import * as repo from '../repositories/family.js';
import type {Client} from '../repositories/people-import.js';
import type {Scope} from '../repositories/enrollment.js';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {wards,options} from '../repositories/timetable.js';
import {policy,enqueue} from '../repositories/transport-alerts.js';
import {resolvePreference} from './notifications-service.js';
import {communicationActions} from './feature-policy.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import {AccessDenied} from './timetable.js';

const uuid=z.string().uuid(),id=z.string().regex(/^[1-9]\d{0,17}$/);
const actions=z.enum(['campuses','rooms','preferences','discussion','history','read','file','send']);
const feature='COMMUNICATION_DIRECT_MESSAGE';
const code='DIRECT_MESSAGE';
function deny():never{throw new AccessDenied('Conversation unavailable for this profile.');}
function access(a:Actor,institutionId:string){
  if(a.tenantId!==institutionId||!['PARENT','TEACHER'].includes(a.roleCode)||!a.permissions.includes('communication.family')
    ||!communicationActions(a.permissions,a.disabledFeatures).inbox||a.disabledFeatures.has(feature))deny();
}
const signatures={'image/png':'89504e470d0a1a0a','image/jpeg':'ffd8ff','application/pdf':'255044462d'};
const upload=z.object({mime:z.enum(['image/png','image/jpeg','application/pdf']),data:z.string().max(2796204)}).refine(f=>{
  const bytes=Buffer.from(f.data,'base64');
  return bytes.length<=2097152&&bytes.toString('base64')===f.data&&bytes.subarray(0,8).toString('hex').startsWith(signatures[f.mime]);
},'Choose a JPEG, PNG or PDF up to 2 MB.');
type Room={teacher:string;group:boolean;label:string;members:Set<string>};
function directory(a:Actor,pairs:repo.Pair[]){
  const rooms=new Map<string,Room>();
  for(const p of pairs){
    const base=p.teacher+':'+p.section;
    if([p.teacher,p.parent].includes(a.profileId)){
      rooms.set(base+':'+p.student+':'+p.parent,{teacher:p.teacher,group:false,
        label:p.child+' / '+(a.roleCode==='PARENT'?p.name:p.guardian)+' / '+p.label,members:new Set([p.teacher,p.parent])});
    }
    if(p.groups&&a.permissions.includes('communication.family.group')){
      if(!rooms.has(base))rooms.set(base,{teacher:p.teacher,label:p.label+' / '+p.name,group:true,members:new Set([p.teacher])});
      rooms.get(base)!.members.add(p.parent);
    }
  }
  for(const [key,r] of rooms)if(!r.members.has(a.profileId))rooms.delete(key);
  return rooms;
}
async function alert(c:Client,s:Scope,a:Actor,r:Room){
  for(const role of ['TEACHER','PARENT']){
    const ids=[...r.members].filter(x=>x!==a.profileId&&(x===r.teacher)===(role==='TEACHER'));
    if(!ids.length)continue;
    const rule=await policy(c,s,code,role);
    if(!rule)continue;
    const locked=!resolvePreference(rule.catalog,{roleCode:role,institutionId:s.institutionId},
      rule.defaults,rule.policies,rule.flags,new Map()).isEditable;
    const audience=(await repo.recipients(c,s,ids,r.group,locked)).filter(x=>resolvePreference(rule.catalog,
      {roleCode:role,institutionId:s.institutionId},rule.defaults,rule.policies,rule.flags,
      x.preference==null?new Map():new Map([[code,x.preference]])).enabled).map(x=>x.id);
    if(audience.length)await enqueue(c,s,audience,'New school message','Open Family conversations to read it.',
      {role,code,sender:'School',deepLink:'notifications_communication.html',priority:'NORMAL'});
  }
}
export async function converse(c:Client,s:Scope,a:Actor,action:z.infer<typeof actions>,body:unknown){
  access(a,s.institutionId);
  if(!env.STUDENT_PII_SECRET)throw new SetupConflict('Private messaging is not configured.');
  const rule=['rooms','preferences'].includes(action)?await policy(c,s,code,a.roleCode):null;
  const alertsEditable=!!rule && resolvePreference(rule.catalog,{roleCode:a.roleCode,institutionId:s.institutionId},
    rule.defaults,rule.policies,rule.flags,new Map()).isEditable;
  if(action==='preferences'){
    if(!alertsEditable)deny();
    const {direct,groups}=z.object({direct:z.boolean(),groups:z.boolean()}).parse(body);
    await repo.preferences(c,s,a,direct,groups);
    await repo.audit(c,s,a,action);
    return {};
  }
  const rooms=directory(a,await repo.pairs(c,s,a));
  if(action==='rooms'){
    const {prefs,states}=await repo.settings(c,s,a,[...rooms.keys()]);
    return {prefs,alertsEditable,rooms:states.map(({room,unread})=>{
      const {label,group}=rooms.get(room)!;
      return {room,label,group,unread};
    })};
  }
  const {room}=z.object({room:z.string().max(150)}).parse(body);
  const r=rooms.get(room);
  if(!r)deny();
  const teacher=a.profileId===r.teacher;
  if(action==='discussion'){
    if(!teacher||!r.group)deny();
    const {replies}=z.object({replies:z.boolean()}).parse(body);
    await repo.discussion(c,s,room,replies);
    await repo.audit(c,s,a,action);
    return {};
  }
  if(action==='read'){
    const {ids}=z.object({ids:z.array(id).max(30)}).parse(body);
    await repo.read(c,s,a,room,ids);
    return {};
  }
  if(action==='file'){
    const fileId=z.object({id}).parse(body).id;
    const out=await repo.file(c,s,a,room,fileId);
    if(!out)deny();
    await repo.audit(c,s,a,action,fileId);
    return {file:out};
  }
  const replies=!r.group||await repo.discussion(c,s,room);
  if(action==='history'){
    const {before}=z.object({before:id.optional()}).parse(body);
    return {replies,teacher,messages:await repo.history(c,s,a,room,r.teacher,before)};
  }
  if(action!=='send'||(!teacher&&!replies))deny();
  const input=z.object({text:z.string().trim().min(1).max(3000),file:upload.optional()}).parse(body);
  const message=await repo.post(c,s,a,room,[...r.members],input.text,input.file?.mime,input.file?.data);
  await alert(c,s,a,r);
  await repo.audit(c,s,a,action,message);
  return {id:message};
}
export async function family(token:string,raw:string,body:unknown){
  const action=actions.parse(raw);
  const {institutionId,campusId}=z.object({institutionId:uuid,campusId:uuid.optional()}).parse(body);
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:institutionId,targetCampusId:campusId,
    linkedStudentCampus:async(a,id)=>(await wards(institutionId,a)).some(w=>w.campusId===id)});
  if(!auth.ok)deny();
  const a=auth.access;
  access(a,institutionId);
  const campuses:{id:string;name:string}[]=(await options(institutionId,a)).campuses;
  if(action==='campuses')return {campuses:campuses.filter(x=>a.roleCode!=='PARENT'||!a.campusId||x.id===a.campusId)};
  if(!campusId||!campuses.some(x=>x.id===campusId))deny();
  for(const featureCode of [feature,'COMMUNICATION_CENTER','NOTIFICATIONS_CENTER']){
    if(!(await resolveFeatureFlag({featureCode,institutionId,campusId})).isEnabled)deny();
  }
  return transaction(c=>converse(c,{institutionId,campusId},a,action,body));
}
