import {z} from 'zod';
import {workflowTransaction,type Receipt} from '../repositories/offline-workflows.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {AccessDenied} from './timetable.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import {lock,type Scope} from '../repositories/enrollment.js';
import type {Client} from '../repositories/people-import.js';
import * as school from '../repositories/timetable.js';
import * as repo from '../repositories/hostel.js';

const uuid=z.string().uuid().transform(v=>v.toLowerCase()),name=z.string().trim().min(1).max(80);
const actions=z.enum(['schools','wards','options','list','search','building','room','maintenance','allocate','vacate','mark','request','change','menu','log']);
const meal=z.enum(['Breakfast','Lunch','Snacks','Dinner']);
const date=z.string().date();
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
function deny():never{throw new AccessDenied('Hostel access denied for this profile or building.');}
function check(ok:unknown,message:string):asserts ok{if(!ok)throw new SetupConflict(message);}
export function rights(a:Actor){
  const has=(p:string)=>a.permissions.includes('hostel.'+p);
  if(!has('view')||a.disabledFeatures.has('HOSTEL'))deny();
  const family=['PARENT','STUDENT'].includes(a.roleCode),warden=a.roleCode==='HOSTEL_WARDEN';
  const manage=!family&&has('manage'),read=has('attendance.view');
  return {family,manage,warden,admin:manage&&!warden,read,mark:!family&&read&&has('attendance.manage'),
    supervise:!family&&has('supervise'),request:a.roleCode==='PARENT'&&has('request')};
}
type Rights=ReturnType<typeof rights>;
type Pass={state:string;maker:string;departure:Date;due:Date};
export function transitions(p:Pass,x:Rights,account:string,now=Date.now()){
  const next:string[]=[];
  if(p.state==='Pending'){
    if(x.request&&p.maker===account)next.push('Cancelled');
    if(x.supervise&&p.maker!==account){
      next.push('Declined');
      if(+p.due>now)next.push('Approved');
    }
  }
  if(x.supervise&&p.state==='Approved'){
    next.push('Cancelled');
    if(+p.departure<=now&&now<+p.due)next.push('Out');
  }
  if(x.supervise&&p.state==='Out')next.push('Returned');
  return next;
}
export async function execute(c:Client,s:Scope,a:Actor,action:z.infer<typeof actions>,body:unknown){
  const x=rights(a);
  const child=x.family?z.object({studentId:uuid}).parse(body).studentId:undefined;
  if(child&&!(await school.wards(s.institutionId,a,c)).some(w=>w.studentId===child&&w.campusId===s.campusId))deny();
  if(action!=='list'&&action!=='search')await lock(c,s);
  const buildings=await repo.buildings(c,s,x.warden?a.profileId:undefined,child);
  const audit=(details:object)=>repo.audit(c,s,a,action,details);
  if(action==='building'){
    if(!x.admin)deny();
    const p=z.object({id:uuid.optional(),name,warden:uuid.optional()}).parse(body);
    if(p.id&&!buildings.some(b=>b.id===p.id))deny();
    if(p.warden&&!(await repo.wardens(c,s)).some(w=>w.id===p.warden))deny();
    const id=await repo.building(c,s,p.name,p.warden,p.id);
    await audit({id,warden:p.warden});
    return {id};
  }
  const input=z.object({building:uuid.optional(),date:date.optional()}).parse(body);
  const b=input.building||buildings[0]?.id,day=input.date||today();
  if(b&&!buildings.some(v=>v.id===b))deny();
  if(action==='list'){
    const base={buildings:buildings.map(({id,name,supervisor,warden})=>({id,name,supervisor,warden:x.admin?warden:undefined})),
      access:x,wardens:x.admin?await repo.wardens(c,s):[],building:b,today:today()};
    if(!b)return base;
    const passes=x.supervise||x.family||x.manage||x.mark?await repo.outings(c,s,b,day,child):[];
    return {...base,rooms:x.family?[]:await repo.rooms(c,s,b),
      residents:await repo.residents(c,s,b,child),menus:await repo.menus(c,s,b,day),
      marks:x.read?await repo.marks(c,s,b,day,child):[],logs:x.supervise?await repo.logs(c,s,b,day):[],
      outings:passes.map(p=>({...p,maker:undefined,actions:transitions(p,x,a.accountId)}))};
  }
  if(!b||!input.building)deny();
  if(action==='search'){
    if(!x.manage)deny();
    return {items:await repo.search(c,s,z.object({q:z.string().trim().min(2).max(80)}).parse(body).q)};
  }
  if(action==='room'){
    if(!x.manage)deny();
    const p=z.object({name,beds:z.number().int().min(1).max(100)}).parse(body);
    const id=await repo.room(c,s,b,p.name,p.beds);
    await audit({building:b,id});
    return {id};
  }
  if(action==='menu'){
    if(!x.manage)deny();
    const p=z.object({date,slot:meal,menu:z.string().trim().min(1).max(400)}).parse(body);
    check(p.date>=today(),'Past menus cannot be edited.');
    await repo.menu(c,s,b,p);
    await audit({building:b,slot:p.slot,day});
    return {};
  }
  if(action==='log'){
    if(!x.supervise)deny();
    const p=z.object({kind:z.enum(['Round','Curfew','Handover','Inspection']),outcome:z.enum(['Clear','Follow-up required','Escalated','Resolved'])}).parse(body);
    await repo.log(c,s,b,a.profileId,p);
    await audit({building:b,...p});
    return {};
  }
  if(action==='change'){
    if(!x.supervise&&!x.request)deny();
    const p=z.object({id:uuid,state:z.enum(['Approved','Declined','Cancelled','Out','Returned'])}).parse(body);
    const pass=(await repo.outings(c,s,b,day,child)).find(o=>o.id===p.id);
    if(!pass)deny();
    check(transitions(pass,x,a.accountId).includes(p.state),'Outing changed or outside the departure window. Refresh first.');
    await repo.change(c,s,p.id,p.state);
    await audit({building:b,...p});
    return {};
  }
  const residents=await repo.residents(c,s,b,child);
  if(action==='maintenance'){
    if(!x.manage)deny();
    const p=z.object({room:uuid,maintenance:z.boolean()}).parse(body);
    if(!(await repo.rooms(c,s,b)).some(r=>r.id===p.room))deny();
    check(!residents.some(r=>r.room===p.room),'Vacate the room before maintenance.');
    await repo.maintenance(c,s,p.room,p.maintenance);
    await audit({building:b,...p});
    return {};
  }
  const stay=z.object({stay:uuid.optional()}).parse(body).stay;
  const resident=residents.find(r=>r.id===stay);
  if(!resident&&(action!=='allocate'||stay))deny();
  const open=stay?(await repo.outings(c,s,b,day,child)).find(o=>o.stay===stay&&['Pending','Approved','Out'].includes(o.state)):undefined;
  if(action==='request'){
    if(!x.request)deny();
    const p=z.object({stay:uuid,purpose:z.enum(['Home visit','Appointment','Family event','Other']),
      departure:z.string().datetime(),due:z.string().datetime()}).parse(body);
    check(!open,'An outing is already open.');
    check(Date.parse(p.departure)>=Date.now()-60000&&Date.parse(p.due)>Math.max(Date.now(),Date.parse(p.departure)),
      'Choose a current or future departure followed by a later return.');
    const id=await repo.request(c,s,a.accountId,p);
    await audit({building:b,id,stay});
    return {id};
  }
  if(action==='mark'){
    if(!x.mark||!resident)deny();
    const p=z.object({stay:uuid,date,slot:z.enum(['Morning','Evening',...meal.options]),status:z.enum(['Present','Absent','Out','Served'])}).parse(body);
    check(p.date===today(),'Use the current hostel day.');
    if(meal.safeParse(p.slot).success){
      check(p.status==='Served'&&resident.plan!=='No meals'&&open?.state!=='Out','Resident not eligible for meal service.');
      check((await repo.menus(c,s,b,day)).some(m=>m.slot===p.slot),'Plan this meal before serving.');
      const session=['Breakfast','Lunch'].includes(p.slot)?'Morning':'Evening';
      const roll=(await repo.marks(c,s,b,day,resident.student)).find(m=>m.slot===session);
      check(roll?.status!=='Absent','Resident was marked absent for this session.');
    }else check(open?.state==='Out'?p.status==='Out':['Present','Absent'].includes(p.status),'Check the current outing status.');
    await repo.mark(c,s,a.profileId,resident.student,p);
    await audit({building:b,...p});
    return {};
  }
  if(!x.manage||!['allocate','vacate'].includes(action))deny();
  check(!open,'Resolve the open outing before moving or vacating.');
  if(action==='vacate'){
    if(!resident)deny();
    await repo.vacate(c,s,resident.id);
    await audit({building:b,stay});
    return {};
  }
  const p=z.object({student:uuid,room:uuid,destination:uuid.optional(),bed:z.number().int().positive(),plan:z.enum(['Standard','Vegetarian','No meals'])}).parse(body);
  if(resident&&resident.student!==p.student)deny();
  const destination=p.destination||b;
  if(destination!==b&&(!resident||!buildings.some(v=>v.id===destination)))deny();
  const targetResidents=destination===b?residents:await repo.residents(c,s,destination);
  const room=(await repo.rooms(c,s,destination)).find(r=>r.id===p.room);
  check(room&&!room.maintenance&&p.bed<=room.beds,'Bed unavailable.');
  check(!targetResidents.some(r=>r.room===p.room&&r.bed===p.bed&&r.id!==stay),'Bed occupied.');
  if(stay)await repo.vacate(c,s,stay);
  const id=await repo.allocate(c,s,p.student,p.room,p.bed,p.plan);
  check(id,'Student unavailable.');
  await audit({building:b,destination,stay,id,room:p.room,bed:p.bed});
  return {id};
}
export async function hostel(token:string,raw:string,body:unknown,receipt?:Receipt){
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
  if(student&&!(await school.wards(target,a)).some(w=>w.studentId===student&&(!campus||w.campusId===campus)))deny();
  const options=await school.options(target,a,student);
  if(!campus)return {campuses:options.campuses};
  const s={institutionId:target,campusId:campus};
  if(!options.campuses.some((c:{id:string})=>c.id===campus)||
    !(await resolveFeatureFlag({...s,featureCode:'HOSTEL'})).isEnabled)deny();
  return workflowTransaction(receipt,a,c=>execute(c,s,a,action,body));
}
