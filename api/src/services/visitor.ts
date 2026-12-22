import {z} from 'zod';
import QRCode from 'qrcode';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {AccessDenied} from './timetable.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import * as school from '../repositories/timetable.js';
import {scope,audit} from '../repositories/finance.js';
import {lock} from '../repositories/procurement.js';
import * as repo from '../repositories/visitor.js';

const uuid=z.string().uuid().transform(v=>v.toLowerCase());
const text=z.string().trim().min(2).max(80);
const kind=z.enum(['Meeting','Guest','Vendor','Delivery','Interview','Government','Maintenance','Emergency','Pickup']);
const state=z.enum(['Pending','Approved','Rejected','Inside','Exited','Released','Collected','Cancelled']);
export const request=z.object({gate:uuid,kind,person:text,host:text,purpose:text,studentId:uuid.optional(),
  starts:z.string().datetime(),expires:z.string().datetime()}).refine(p=>{
    const start=Date.parse(p.starts),end=Date.parse(p.expires);
    return (p.kind==='Pickup')===!!p.studentId&&start<end&&end-start<=12*3600000&&
      new Date(start+19800000).toISOString().slice(0,10)===new Date(end+19800000).toISOString().slice(0,10);
  },'Use a single IST day and a valid window of at most 12 hours.');
export type Request=z.infer<typeof request>;
function deny():never{throw new AccessDenied('Campus security action not permitted.');}
export function rights(a:Actor){
  const has=(key:string)=>a.permissions.includes(key);
  if(!has('visitor.view')||a.disabledFeatures.has('VISITOR_MANAGEMENT')||
    ['STUDENT','VENDOR'].some(r=>r===a.roleCode||a.roleCodes?.includes(r)))deny();
  const family=a.roleCode==='PARENT',staff=!family;
  return {family,pickup:family&&has('pickup.request'),register:staff&&has('visitor.register'),manage:staff&&has('visitor.manage'),
    gate:staff&&has('visitor.gate'),approve:staff&&has('visitor.approve'),alert:staff&&has('visitor.alert'),
    release:staff&&has('pickup.approve')&&(a.roleCode==='TEACHER'||has('visitor.manage'))};
}
export type Access=ReturnType<typeof rights>;
type Pass={kind:string;state:string;expired:boolean;valid:boolean;linked:boolean;maker:string;own:boolean;reviewer:string;releaser:string};
export function allowed(r:Pass,x:Access,account:string){
  const pickup=r.kind==='Pickup',actions:string[]=[];
  if(['Pending','Approved','Released'].includes(r.state)&&(r.own||x.manage))actions.push('Cancelled');
  if(r.state==='Pending'&&r.maker!==account&&(pickup?x.release:x.approve)){
    actions.push('Rejected');
    if(!r.expired&&r.linked)actions.push('Approved');
  }
  if(pickup&&r.linked&&r.state==='Approved'&&r.valid&&x.release&&r.maker!==account)actions.push('Released');
  if(x.gate){
    if(!pickup&&r.state==='Approved'&&r.valid)actions.push('Inside');
    if(!pickup&&r.state==='Inside')actions.push('Exited');
    if(pickup&&r.linked&&r.state==='Released'&&r.valid&&![r.maker,r.reviewer,r.releaser].includes(account))actions.push('Collected');
  }
  return actions;
}
const gateStates=['Inside','Exited','Collected'];
export async function qr(code:string){
  return QRCode.toDataURL(code,{width:300,margin:4,errorCorrectionLevel:'M'});
}
export async function visitor(token:string,raw:string,body:unknown){
  const action=z.enum(['schools','wards','options','list','gate','sign','request','pass','scan','change','alert','resolve','history']).parse(raw);
  const target=action==='schools'?undefined:z.object({institutionId:uuid}).parse(body).institutionId;
  const campus=!target||action==='options'||action==='wards'?undefined:z.object({campusId:uuid}).parse(body).campusId;
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target,targetCampusId:campus,
    linkedStudentCampus:target?async(a,id)=>(await school.wards(target,a)).some(w=>w.campusId===id):undefined});
  if(!auth.ok)deny();
  const a=auth.access,x=rights(a);
  if(!target)return {schools:await school.schools(a),family:x.family};
  if(action==='wards')return {wards:await school.wards(target,a)};
  const student=x.family?z.object({studentId:uuid}).parse(body).studentId:undefined;
  if(student&&!(await school.wards(target,a)).some(w=>w.studentId===student&&(!campus||w.campusId===campus)))deny();
  const options=await school.options(target,a,student);
  if(!campus)return {campuses:options.campuses};
  const s={institutionId:target,campusId:campus};
  if(!options.campuses.some((c:{id:string})=>c.id===campus)||
    !(await resolveFeatureFlag({...s,featureCode:'VISITOR_MANAGEMENT'})).isEnabled)deny();
  if(action==='gate'&&!x.manage||action==='scan'&&!x.gate||['alert','resolve'].includes(action)&&!x.alert)deny();
  const write=['gate','request','change','alert','resolve'].includes(action);
  const notify=write&&(await resolveFeatureFlag({...s,featureCode:'NOTIFICATIONS_CENTER'})).isEnabled;
  return transaction(async c=>{
    await scope(c,target,write);
    await lock(c,s,write);
    const log=(subject:string)=>audit(c,target,a,'visitor_'+action,{campus,subject});
    if(action==='sign'){
      const {gate}=z.object({gate:uuid}).parse(body);
      if(!x.manage||!(await repo.gates(c,s)).some((g:{id:string})=>g.id===gate))deny();
      await log(gate);
      return {image:await qr('GATE-'+gate)};
    }
    if(action==='gate'){
      const p=z.object({name:text,earliest:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)}).parse(body);
      await log(await repo.addGate(c,s,a.profileId,p.name,p.earliest));
      return {saved:true};
    }
    if(action==='alert'){
      const p=z.object({kind:z.enum(['Medical','Fire','Security','Other']),location:text,confirmed:z.literal(true)}).parse(body);
      const id=await repo.incident(c,s,a.profileId,p);
      const queued=notify?await repo.notify(c,s,'Emergency'):0;
      await log(id);return {queued};
    }
    if(action==='resolve'){
      const p=z.object({id:uuid,confirmed:z.literal(true)}).parse(body);
      await repo.resolve(c,s,a.profileId,p.id);await log(p.id);return {saved:true};
    }
    if(action==='request'){
      const p=request.parse(body);
      if(p.kind==='Pickup'?!x.pickup||p.studentId!==student:!x.register)deny();
      if(Date.parse(p.expires)<=Date.now()||Date.parse(p.starts)>Date.now()+90*86400000)
        throw new SetupConflict('Select an unexpired appointment within 90 days.');
      const key=await repo.request(c,s,a,p);
      await repo.event(c,s,key,1,a.profileId,'Pending');
      if(notify)await repo.notify(c,s,'Pending',student);
      await log(key);return {saved:true};
    }
    const filter=action==='list'?z.object({q:z.string().trim().max(80).default(''),page:z.number().int().min(0).max(100000).default(0),
      day:z.string().date().optional(),state:state.or(z.literal('')).default('')}).parse(body):
      action==='scan'?z.object({code:uuid}).parse(body):z.object({id:uuid}).parse(body);
    const rows=await repo.passes(c,s,a,x,student,filter,write);
    const actionsFor=(r:typeof rows[number])=>allowed(r,{...x,release:x.release&&(a.roleCode!=='TEACHER'||r.assigned)},a.accountId);
    const present=(r:typeof rows[number],scan=false)=>{
      const {creator,maker,reviewer,releaser,student:childId,linked,...safe}=r;
      return {...safe,actions:actionsFor(r).filter(t=>gateStates.includes(t)===scan)};
    };
    if(action==='list'){
      if(rows.length)await log('list');
      return {access:x,rows:rows.map((r:typeof rows[number])=>present(r)),gates:await repo.gates(c,s),
        ...(x.gate||x.manage||x.alert?await repo.dashboard(c,s):{})};
    }
    const [r]=rows;
    if(!r)throw new SetupConflict('Pass unavailable at this campus.');
    await log(r.id);
    if(action==='history')return {events:await repo.history(c,s,r.id)};
    if(action==='scan')return {row:present(r,true)};
    if(action==='pass'){
      if(!r.own||!['Approved','Released','Inside'].includes(r.state)||r.state!=='Inside'&&r.expired||!r.linked)deny();
      const code=await repo.code(c,s,r.id,a.profileId);
      return {image:await qr(code),code};
    }
    const p=z.object({version:z.number().int().positive(),state,code:uuid.optional(),gate:uuid.optional(),confirmed:z.literal(true)}).parse(body);
    if(!actionsFor(r).includes(p.state))deny();
    if(gateStates.includes(p.state)&&(!p.code||p.gate!==r.gate_id))throw new SetupConflict('Scan the pass at the approved gate.');
    await repo.change(c,s,r.id,p.version,a.accountId,p.state,p.code);
    await repo.event(c,s,r.id,p.version+1,a.profileId,p.state);
    if(notify)await repo.notify(c,s,p.state,undefined,r.creator);
    return {saved:true};
  });
}
