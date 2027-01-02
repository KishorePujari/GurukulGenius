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
const actions=z.enum(['campuses','rooms','preferences','discussion','history','read','file','send','configure','delivered']);
const feature='COMMUNICATION_DIRECT_MESSAGE';
const code='DIRECT_MESSAGE';
function deny():never{throw new AccessDenied('Conversation unavailable for this profile.');}
function access(a:Actor,institutionId:string){
  if(a.tenantId!==institutionId||!['PARENT','TEACHER'].includes(a.roleCode)||!a.permissions.includes('communication.family')
    ||!communicationActions(a.permissions,a.disabledFeatures).inbox||a.disabledFeatures.has(feature))deny();
}
const signatures={'image/png':'89504e470d0a1a0a','image/jpeg':'ffd8ff','application/pdf':'255044462d',
  'audio/webm':'1a45dfa3','audio/ogg':'4f676753','video/webm':'1a45dfa3','audio/mp4':'66747970','video/mp4':'66747970'};
import {scan} from './managed-files.js';
const upload=z.object({mime:z.enum(['image/png','image/jpeg','application/pdf','audio/webm','audio/ogg','audio/mp4','video/mp4','video/webm']),data:z.string().max(11184812)}).refine(f=>{
  const bytes=Buffer.from(f.data,'base64');
  return bytes.length<=8388608&&bytes.toString('base64')===f.data&&bytes.subarray(f.mime.endsWith('/mp4')?4:0,8).toString('hex').startsWith(signatures[f.mime]);
},'Choose a supported file up to 8 MB.');
export const queuedChatFile=upload;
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
async function alert(c:Client,s:Scope,a:Actor,r:Room,room:string,message:string){
  for(const role of ['TEACHER','PARENT']){
    const ids=[...r.members].filter(x=>x!==a.profileId&&(x===r.teacher)===(role==='TEACHER'));
    if(!ids.length)continue;
    const rule=await policy(c,s,code,role);
    if(!rule)continue;
    const decision=resolvePreference(rule.catalog,{roleCode:role,institutionId:s.institutionId,campusId:s.campusId},
      rule.defaults,rule.policies,rule.flags,new Map(),r.group?'group':'standard');
    if(!decision.featureEnabled||(!decision.isEditable&&!decision.enabled))continue;
    const audience=await repo.recipients(c,s,ids,!decision.isEditable,room,decision.enabled);
    if(audience.length)await enqueue(c,s,audience,'New school message','Open Messages to read it.',
      {role,code,sender:'School',deepLink:'notifications_communication.html?view=messages',priority:'NORMAL'},message);
  }
}
export async function converse(c:Client,s:Scope,a:Actor,action:z.infer<typeof actions>,body:unknown,child?:string){
  access(a,s.institutionId);
  if(!env.STUDENT_PII_SECRET)throw new SetupConflict('Private messaging is not configured.');
  const rule=['rooms','preferences','configure'].includes(action)?await policy(c,s,code,a.roleCode):null;
  const alertsEditable=a.permissions.includes('communication.family.group') && !!rule && resolvePreference(rule.catalog,{roleCode:a.roleCode,institutionId:s.institutionId},
    rule.defaults,rule.policies,rule.flags,new Map(),'group').isEditable;
  if(action==='preferences'){
    if(!alertsEditable)deny();
    const {groups}=z.object({groups:z.boolean()}).parse(body);
    await repo.preferences(c,s,a,true,groups);
    await repo.audit(c,s,a,action);
    return {};
  }
  const pairs=await repo.pairs(c,s,a);
  const rooms=directory(a,pairs);
  if(child){
    // Filter destinations, not the audience of an authorized group send.
    const linked=directory(a,pairs.filter(p=>p.student===child&&p.parent===a.profileId));
    for(const key of rooms.keys())if(!linked.has(key))rooms.delete(key);
  }
  if(action==='delivered'&&body&&typeof body==='object'&&'receipts' in body){
    const {receipts}=z.object({receipts:z.array(z.object({room:z.string().max(150),id})).max(100)}).parse(body);
    if(receipts.some(x=>!rooms.has(x.room)))deny();
    await repo.deliverBatch(c,s,a,receipts);
    return {};
  }
  if(action==='rooms'){
    if(z.object({countOnly:z.boolean().optional()}).parse(body).countOnly)
      return {count:await repo.unread(c,s,a,[...rooms.keys()])};
    const {prefs,states}=await repo.settings(c,s,a,[...rooms.keys()]);
    const {alertThread}=z.object({alertThread:uuid.optional()}).parse(body);
    const target=alertThread&&await repo.alertTarget(c,s.institutionId,a.profileId,alertThread);
    const openRoom=target&&target.campusId===s.campusId&&rooms.has(target.room)?target.room:undefined;
    return {openRoom,prefs:{...prefs,direct:true},alertsEditable,hours:await repo.hours(c,s.institutionId),rooms:states.map(({room,...state})=>{
      const {label,group}=rooms.get(room)!;
      return {room,label,group,...state,muted:group&&alertsEditable&&!!state.muted};
    })};
  }
  const {room}=z.object({room:z.string().max(150)}).parse(body);
  const r=rooms.get(room);
  if(!r)deny();
  const teacher=a.profileId===r.teacher;
  if(action==='configure'){
    const {pinned,muted,archived}=z.object({pinned:z.boolean(),muted:z.boolean(),archived:z.boolean()}).parse(body);
    if(muted&&(!r.group||!alertsEditable))deny();
    await repo.configure(c,s,a,room,pinned,muted,archived);
    await repo.audit(c,s,a,action);
    return {};
  }
  if(action==='discussion'){
    if(!teacher||!r.group)deny();
    const {replies}=z.object({replies:z.boolean()}).parse(body);
    await repo.discussion(c,s,room,replies);
    await repo.audit(c,s,a,action);
    return {};
  }
  if(action==='read'||action==='delivered'){
    const {ids}=z.object({ids:z.array(id).max(30)}).parse(body);
    await repo.delivered(c,s,a,room,ids);
    if(action==='read')await repo.read(c,s,a,room,ids);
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
  if(!teacher&&!(await repo.hours(c,s.institutionId)).available)throw new SetupConflict('Outside school messaging hours.');
  const input=z.object({text:z.string().trim().min(1).max(3000),file:upload.optional(),clientId:uuid.optional(),replyTo:id.optional()}).parse(body);
  if(input.file)await scan(Buffer.from(input.file.data,'base64'));
  const message=await repo.post(c,s,a,room,[...r.members],input.text,input.file?.mime,input.file?.data,input.clientId,input.replyTo);
  if(!message){
    const prior=input.clientId&&await repo.existing(c,s,a,room,input.clientId);
    if(!prior)deny();
    return {id:prior};
  }
  await alert(c,s,a,r,room,message);
  await repo.audit(c,s,a,action,message);
  return {id:message};
}
export async function family(token:string,raw:string,body:unknown,child?:string){
  const action=actions.parse(raw);
  const {institutionId,campusId}=z.object({institutionId:uuid,campusId:uuid.optional()}).parse(body);
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:institutionId,targetCampusId:campusId,
    linkedStudentCampus:async(a,id)=>(await wards(institutionId,a)).some(w=>w.campusId===id)});
  if(!auth.ok)deny();
  const a=auth.access;
  if(action==='preferences'&&body&&typeof body==='object'&&'schoolHours' in body){
    if(a.tenantId!==institutionId||!['SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(a.roleCode)||
       !a.permissions.includes('notifications.policy.institution.manage')||!communicationActions(a.permissions,a.disabledFeatures).inbox||
       a.disabledFeatures.has(feature))deny();
    const time=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
    const change=z.union([z.literal('get'),z.object({opens:time,closes:time}).strict().refine(t=>t.opens!==t.closes),z.null()]).parse(body.schoolHours);
    return transaction(async c=>{
      const hours=await repo.hours(c,institutionId,change==='get'?undefined:change);
      if(change!=='get')await repo.audit(c,{institutionId,campusId:a.campusId||''},a,'hours');
      return {hours};
    });
  }
  access(a,institutionId);
  if(a.roleCode==='PARENT'){
    const {studentId}=z.object({studentId:uuid.optional()}).parse(body);
    if(child&&studentId&&child!==studentId)deny();
    child=child||studentId;
    if(child&&!(await wards(institutionId,a)).some(w=>w.studentId===child&&(!campusId||w.campusId===campusId)))deny();
  }
  const campuses:{id:string;name:string}[]=(await options(institutionId,a)).campuses;
  if(action==='campuses'){
    const allowed=campuses.filter(x=>a.roleCode!=='PARENT'||!a.campusId||x.id===a.campusId);
    const {alertThread}=z.object({alertThread:uuid.optional()}).parse(body);
    const target=alertThread&&await transaction(c=>repo.alertTarget(c,institutionId,a.profileId,alertThread));
    return {campuses:allowed,alertCampus:target&&allowed.some(x=>x.id===target.campusId)?target.campusId:undefined};
  }
  if(!campusId||!campuses.some(x=>x.id===campusId))deny();
  for(const featureCode of [feature,'COMMUNICATION_CENTER','NOTIFICATIONS_CENTER']){
    if(!(await resolveFeatureFlag({featureCode,institutionId,campusId})).isEnabled)deny();
  }
  return transaction(c=>converse(c,{institutionId,campusId},a,action,body,child));
}
