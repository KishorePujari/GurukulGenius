import {z} from 'zod';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {AccessDenied} from './timetable.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import * as school from '../repositories/timetable.js';
import {scope} from '../repositories/finance.js';
import {lock} from '../repositories/procurement.js';
import * as repo from '../repositories/school-health.js';

const uuid=z.string().uuid().transform(v=>v.toLowerCase());

const short=z.string().trim().min(1).max(120),note=z.string().trim().min(1).max(1500);
const contact=z.object({name:short,relationship:short,phone:z.string().trim().regex(/^\+?\d{7,15}$/)});
const linked=z.object({ref:uuid});
const schemas={
  profile:z.object({allergies:note,history:note,bloodGroup:short,contacts:z.array(contact).min(1).max(3)}),
  visit:z.object({summary:note,privateNote:note}),
  close:linked.extend({outcome:z.enum(['Returned to class','Sent home','Referred','Emergency transfer']),summary:note}),
  order:z.object({medicine:short,dose:short,route:short,prescriber:short,scheduled:z.string().datetime()}),
  consent:linked.extend({confirmed:z.literal(true)}),revoke:linked,cancel:linked,
  dose:linked.extend({result:z.enum(['Given','Held','Refused']),details:note,checked:z.literal(true)})
};
type Action=keyof typeof schemas;
type Event={id:string;kind:Action;ref:string|null;data:Record<string,any>};
function deny():never{throw new AccessDenied('School health access denied.');}
export function rights(a:Actor){
  const has=(key:string)=>a.permissions.includes('health.'+key);
  const family=a.roleCode==='PARENT';
  if(!has('view')||a.disabledFeatures.has('HEALTH_RECORDS')||
    !family&&!['HEALTH_ADMIN','HEALTH_OFFICER','SUPER_ADMIN'].includes(a.roleCode))deny();
  return {family,update:!family&&has('update'),manage:!family&&has('manage'),consent:family&&has('consent')};
}
function conflict(message:string):never{throw new SetupConflict(message);}
export function transition(events:Event[],action:Action,raw:unknown,x:ReturnType<typeof rights>,now=Date.now()){
  if(!(action==='profile'?x.update:['consent','revoke'].includes(action)?x.consent:x.manage))deny();
  const {ref,...data}=schemas[action].parse(raw) as Record<string,any>;
  const active=(e:Event)=>!events.some(r=>r.ref===e.id&&r.kind!=='consent');
  if(action==='visit'&&events.some(e=>e.kind==='visit'&&active(e)))conflict('Close the open visit first.');
  if(action==='order'){
    if(Date.parse(data.scheduled)<=now)conflict('Choose a future time.');
    if(events.some(e=>e.kind==='order'&&active(e)&&e.data.medicine.toLowerCase()===data.medicine.toLowerCase()
      &&Date.parse(e.data.scheduled)===Date.parse(data.scheduled)))conflict('Dose already scheduled.');
  }
  if(ref){
    const target=events.find(e=>e.id===ref&&e.kind===(action==='close'?'visit':'order'));
    if(!target||!active(target))conflict('Record closed or unavailable.');
    const approved=events.some(e=>e.ref===ref&&e.kind==='consent');
    const due=Date.parse(target.data.scheduled);
    if(action==='consent'&&(approved||now>=due))conflict('Consent already recorded or request expired.');
    if(action==='dose'){
      if(!approved||!events.some(e=>e.kind==='profile'))conflict('Clinical profile and consent required.');
      if(now<due||now>=due+3600000)conflict('Log only during the scheduled hour.');
    }
  }
  return {ref,data};
}
export function present(events:Event[],family:boolean,reveal:boolean){
  return events.map(e=>{
    const {privateNote,...shared}=e.data;
    if(e.kind==='profile')shared.contacts=e.data.contacts.map((v:{phone:string})=>({...v,
      phone:!family&&reveal?v.phone:'****'+v.phone.slice(-4)}));
    return {...e,data:family?shared:{...shared,privateNote}};
  });
}
export async function health(token:string,raw:string,body:unknown){
  const action=z.enum(['schools','wards','options','search','chart','reveal','profile','visit','close','order','consent','revoke','dose','cancel']).parse(raw);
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
    !(await resolveFeatureFlag({...s,featureCode:'HEALTH_RECORDS'})).isEnabled)deny();
  if(action==='search'&&x.family||action==='reveal'&&!x.update)deny();
  const write=!['chart','reveal','search'].includes(action);
  const notify=write&&!x.family&&(await resolveFeatureFlag({...s,featureCode:'NOTIFICATIONS_CENTER'})).isEnabled;
  return transaction(async c=>{
    await scope(c,target,write);
    await lock(c,s,write);
    if(action==='search'){
      const p=z.object({q:z.string().trim().min(2).max(80),page:z.number().int().min(0).max(10000)}).parse(body);
      await repo.audit(c,s,a,action);
      return {matches:await repo.search(c,s,p.q,p.page)};
    }
    const {studentId}=z.object({studentId:uuid}).parse(body);
    if(x.family&&!(await school.wards(target,a,c)).some(w=>w.studentId===studentId&&w.campusId===campus))deny();
    if(repo.secret().length<32)conflict('Configure HEALTH_RECORD_SECRET before opening charts.');
    const chart={...s,studentId};
    const person=await repo.student(c,chart,write);
    if(!person)deny();
    const events:Event[]=await repo.events(c,chart);
    const version=(person.revision||'')+':'+(events[0]?.id||'');
    await repo.audit(c,s,a,action,studentId);
    if(!write){
      const intake=person.intake,latestProfile=events.find(e=>e.kind==='profile');
      if(action!=='reveal')delete intake.emergencyContact;
      return {name:person.name,admission:person.admission,access:x,version,
        intake:x.family?undefined:intake,events:present(events.filter(e=>e.kind!=='profile'||e===latestProfile),x.family,action==='reveal')};
    }
    if(z.object({version:z.string().max(120)}).parse(body).version!==version)conflict('Chart changed. Refresh before continuing.');
    const {ref,data}=transition(events,action as Action,body,x);
    await repo.append(c,chart,a,action,data,ref);
    return {queued:notify?await repo.notify(c,chart):0};
  });
}
