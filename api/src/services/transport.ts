import {z} from 'zod';
import {randomBytes,createHash} from 'node:crypto';
import {workflowTransaction,type Receipt} from '../repositories/offline-workflows.js';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {lock,type Scope} from '../repositories/enrollment.js';
import * as school from '../repositories/timetable.js';
import * as repo from '../repositories/transport.js';
import * as alerts from '../repositories/transport-alerts.js';
import {resolvePreference} from './notifications-service.js';
import type {Client} from '../repositories/people-import.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import {AccessDenied} from './timetable.js';

const uuid=z.string().uuid(),name=z.string().trim().min(1).max(80),date=z.string().date();
const time=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const vehicle=z.object({id:uuid.optional(),registration:name.toUpperCase(),seats:z.number().int().min(1).max(150),active:z.boolean(),
  documents:z.object({insurance:date,fitness:date,pollution:date,permit:date,registration:date})});
export const route=z.object({id:uuid.optional(),name,vehicle:uuid,driver:uuid,attendant:uuid.optional(),licence:date,
  stops:z.array(z.object({name,pickup:time,drop:time})).min(1).max(100)})
  .refine(x=>x.driver!==x.attendant,'Choose different crew members.')
  .refine(x=>new Set(x.stops.map(t=>t.name.toLowerCase())).size===x.stops.length,'Stop names must be distinct.');
const position=z.object({lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180),accuracy:z.number().nonnegative().max(10000)});
const direction=z.enum(['Pickup','Drop']);
export type Direction=z.infer<typeof direction>;
export type Vehicle=z.infer<typeof vehicle>;
export type Route=z.infer<typeof route>;
export type Position=z.infer<typeof position>;
export type Rider={id:string;direction:Direction|'Both';name:string;code:string;stop:string;active:boolean};
const actions=z.enum(['schools','wards','options','list','students','vehicle','route','retire','assign','remove','roster',
  'start','mark','delay','finish','position','history','log','arrive','journeys']);
type Action=z.infer<typeof actions>;
function deny():never {throw new AccessDenied('Transport unavailable for this profile or assignment.');}
function check(ok:unknown,error:string):asserts ok {if (!ok) throw new SetupConflict(error);}
export function access(a:Actor,action:Action) {
  const family=['PARENT','STUDENT'].includes(a.roleCode);
  const crew=['DRIVER','ATTENDANT'].includes(a.roleCode);
  const manage=!family&&!crew&&a.permissions.includes('transport.manage');
  const operate=crew&&a.permissions.includes('transport.operate');
  if (a.disabledFeatures.has('TRANSPORT_MANAGEMENT')||!manage&&!a.permissions.includes('transport.view')) deny();
  if (action==='journeys'&&!family) deny();
  if (!manage&&!['schools','wards','options','list','journeys'].includes(action)&&!(operate&&['roster','start','mark','finish','position','delay','arrive'].includes(action))) deny();
  if (action==='position'&&!operate) deny();
  return {family,manage,operate,crew};
}
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
export function warnings(docs:Record<string,string>,now=today()) {
  return Object.entries(docs).map(([document,date])=>({document,date,days:(Date.parse(date)-Date.parse(now))/86400000}))
    .filter(d=>d.days<=30).sort((x,y)=>x.days-y.days);
}
export function fits(rows:Pick<Rider,'direction'>[],seats:number) {
  return direction.options.every(d=>rows.filter(x=>x.direction===d||x.direction==='Both').length<=seats);
}
export function validMark(previous:string|undefined,next:string) {
  return previous==='Boarded'?next==='Alighted':!previous&&['Boarded','Absent'].includes(next);
}
function summary(t:NonNullable<Awaited<ReturnType<typeof repo.trip>>>) {
  return t.roster.map(x=>({...x,events:t.events.filter(e=>e.student===x.id)}));
}
export function orderedStops(stops:Route['stops'],direction:Direction) {
  const key=direction==='Pickup'?'pickup':'drop';
  return [...stops].sort((a,b)=>a[key].localeCompare(b[key]));
}
async function notify(c:Client,s:Scope,students:string[],direction:Direction,event:'Boarded'|'Alighted'|'Absent'|'Arrival'|number,recorded?:number) {
  if (!students.length) return;
  const policy=await alerts.policy(c,s);
  if (!policy) return;
  const recipients=(await alerts.audience(c,s,students)).filter(x=>{
    const prefs=new Map<string,boolean>();
    if (x.preference!==null) prefs.set('TRANSPORT_ALERT',x.preference);
    return resolvePreference(policy.catalog,{roleCode:'PARENT',institutionId:s.institutionId},
      policy.defaults,policy.policies,policy.flags,prefs).enabled;
  });
  if (!recipients.length) return;
  const body=event==='Arrival'?'The bus has reached your assigned stop.':
    event==='Absent'?'Your child was marked absent for this bus trip.':
    event==='Boarded'?'Your child has boarded the bus.':event==='Alighted'?'Your child has left the bus.':
    event===0?'The bus is back on schedule.':`The bus is running ${event} minute${event===1?'':'s'} late.`;
  const text=recorded?'Offline report at '+new Date(recorded).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+
    ' IST: '+event+'. This is not a live status.':body;
  await alerts.enqueue(c,s,recipients.map(x=>x.id),direction==='Pickup'?'School bus pickup':'School bus drop-off',text);
}
export async function execute(c:Client,s:Scope,a:Actor,op:Action,body:unknown,recorded?:number) {
  const rights=access(a,op);
  const {family,manage,operate,crew}=rights;
  if(op==='position'){
    const p=position.extend({route:uuid,trip:uuid,profileId:uuid.optional()}).parse(body);
    if(p.profileId && p.profileId!==a.profileId)deny();
    if(!await repo.locate(c,s,p.route,p.trip,a.profileId,position.parse(p)))deny();
    await repo.signal(c,s,p.trip,true);
    await repo.audit(c,s,a,op,p.trip,{});
    return {id:p.trip};
  }
  const child=family?z.object({studentId:uuid}).parse(body).studentId:undefined;
  if (child&&!(await school.wards(s.institutionId,a,c)).some(x=>x.studentId===child&&x.campusId===s.campusId)) deny();
  if (op==='journeys') {
    if(!child)deny();
    const {page}=z.object({page:z.number().int().min(1).max(100000)}).parse(body);
    const rows=await repo.journeys(c,s,child,page);
    return {items:rows.slice(0,25),more:rows.length>25};
  }
  if (!['list','students','roster','history','log'].includes(op)) await lock(c,s);
  if (op==='students') return {items:await repo.students(c,s,z.object({q:z.string().trim().max(80)}).parse(body).q)};
  if (op==='history') {
    const rows=await repo.history(c,s,z.object({page:z.number().int().min(1).max(100000)}).parse(body).page);
    return {items:rows.slice(0,25),more:rows.length>25};
  }
  if (op==='log') {
    const trip=await repo.trip(c,s,z.object({trip:uuid}).parse(body).trip);
    if (!trip) deny();
    return {rows:summary(trip)};
  }
  const routes=await repo.routes(c,s,crew?a.profileId:undefined,child);
  const vehicles=manage&&['list','route'].includes(op)?await repo.vehicles(c,s):[];
  const people=manage&&['list','route'].includes(op)||op==='start'?await repo.crew(c,s):[];
  const assigned=(r:Route)=>people.some(p=>p.id===r.driver&&p.role==='DRIVER')&&
    (!r.attendant||people.some(p=>p.id===r.attendant&&p.role==='ATTENDANT'));
  if (op==='list') {
    const items=[];
    for (const r of routes) {
      const base={id:r.id,name:r.name,registration:r.registration,trip:r.trip,direction:r.direction,started:r.started,delay:r.delay};
      if (family) {
        const t=r.trip?await repo.trip(c,s,r.trip):null;
        const aboard=t?.roster.some(x=>x.id===child);
        const events=aboard&&t?t.events.filter(x=>x.student===child):[];
        const tracking=aboard&&!['Absent','Alighted'].includes(events.at(-1)?.mark??'');
        items.push({...base,trip:aboard?r.trip:null,direction:aboard?r.direction:null,started:aboard?r.started:null,
          delay:aboard?r.delay:0,usage:r.usage,stops:r.stops.filter(x=>x.name===r.stop),
          arrived:!!aboard&&r.reached.includes(r.stop),
          events,position:tracking?r.position:null,located:tracking?r.located:null});
      } else if (manage||operate) {
        items.push({...r,stops:r.trip?orderedStops(r.stops,r.direction):r.stops,warnings:warnings({...r.documents,licence:r.licence})});
      } else items.push(base);
    }
    return {rights,items,vehicles:vehicles.map(v=>({...v,warnings:warnings(v.documents)})),crew:people};
  }
  let id:string;
  let details:object={};
  if (op==='vehicle') {
    const v=vehicle.parse(body);
    const current=routes.find(x=>x.vehicle===v.id);
    if (current) {
      check(!current.trip,'Finish this trip before editing its vehicle.');
      check(fits(await repo.riders(c,s,current.id),v.seats),'Capacity below assigned riders.');
    }
    id=await repo.vehicle(c,s,v);
    details={documents:v.documents,active:v.active};
  } else if (op==='route') {
    const input=route.parse(body);
    const v=vehicles.find(x=>x.id===input.vehicle);
    check(v?.active&&assigned(input),'Choose an active vehicle and assigned campus crew.');
    if (input.id) {
      const current=routes.find(x=>x.id===input.id);
      if (!current) deny();
      check(!current.trip,'Cannot edit an active trip.');
      const rows=await repo.riders(c,s,current.id);
      check(fits(rows,v.seats)&&rows.every(row=>input.stops.some(x=>x.name===row.stop)),'Check capacity and remove affected assignments before changing stops.');
    }
    id=await repo.route(c,s,input);
    details={vehicle:v.id,driver:input.driver,attendant:input.attendant,licence:input.licence};
  } else {
    const routeId=z.object({route:uuid}).parse(body).route;
    const r=routes.find(x=>x.id===routeId);
    if (!r) deny();
    id=r.id;
    const t=r.trip?await repo.trip(c,s,r.trip):null;
    if (op==='roster') {
      if (t) return {rows:summary(t),trip:r.trip};
      if (!manage) return {rows:[],trip:null};
      return {rows:await repo.riders(c,s,r.id),trip:null};
    }
    if (['assign','remove','retire','start'].includes(op)) {
      check(!r.trip,'Finish the active trip first.');
      const rows=await repo.riders(c,s,r.id);
      if (op==='retire') {
        check(!rows.length,'Remove riders before retiring the route.');
        await repo.remove(c,s,r.id);
      } else if (op==='remove') {
        const {student}=z.object({student:uuid}).parse(body);
        check(await repo.remove(c,s,r.id,student),'Assignment already removed.');
        details={student};
      } else if (op==='assign') {
        const p=z.object({student:uuid,stop:name,direction:z.enum(['Pickup','Drop','Both'])}).parse(body);
        check(r.active&&r.stops.some(x=>x.name===p.stop),'Choose an active vehicle and valid stop.');
        check(fits([...rows,p],r.seats),'No seats available in this direction.');
        check(await repo.assign(c,s,r.id,p.student,p.stop,p.direction),'Student unavailable.');
        details=p;
      } else {
        const dir=z.object({direction}).parse(body).direction;
        check(r.active&&assigned(r)&&!warnings({...r.documents,licence:r.licence}).some(x=>x.days<0),'Inactive vehicle, unavailable crew or expired document.');
        const roster=rows.filter(x=>x.direction===dir||x.direction==='Both');
        check(roster.length&&roster.every(x=>x.active)&&roster.length<=r.seats,'Check riders and capacity for this trip.');
        id=await repo.start(c,s,r,dir,roster);
        details={route:r.id,direction:dir};
      }
    } else {
      check(t&&r.trip&&r.trip===z.object({trip:uuid}).parse(body).trip,'Trip changed. Refresh first.');
      id=r.trip;
      if (op==='arrive') {
        const {stop}=z.object({stop:name}).parse(body);
        const next=orderedStops(t.snapshot.stops,t.direction).find(x=>!r.reached.includes(x.name));
        check(next?.name===stop,'Stop changed. Refresh the route before confirming.');
        await repo.arrive(c,s,id,stop,a.profileId);
        const riders=summary(t).filter(x=>x.stop===stop&&
          (t.direction==='Pickup'?!x.events.length:x.events.at(-1)?.mark==='Boarded'));
        await notify(c,s,riders.map(x=>x.id),t.direction,'Arrival');
        details={stop};
      } else if (op==='mark') {
        const p=z.object({student:uuid,mark:z.enum(['Boarded','Alighted','Absent'])}).parse(body);
        const rider=summary(t).find(x=>x.id===p.student);
        if (!rider) deny();
        check(validMark(rider.events.at(-1)?.mark,p.mark),'Invalid boarding order. Refresh the roster.');
        await repo.mark(c,s,id,p.student,p.mark,a.profileId);
        if(recorded)check(recorded>=Date.parse(t.started)-60000,'Trip started after this offline mark.');
        await notify(c,s,[p.student],t.direction,p.mark,recorded);
        details=recorded?{...p,recorded}:p;
      } else if (op==='delay') {
        const {minutes}=z.object({minutes:z.number().int().min(0).max(360)}).parse(body);
        await repo.change(c,s,id,op,minutes);
        if (minutes!==t.delay) {
          const remaining=summary(t).filter(x=>!['Absent','Alighted'].includes(x.events.at(-1)?.mark??''));
          await notify(c,s,remaining.map(x=>x.id),t.direction,minutes);
        }
        details={minutes};
      } else {
        check(op==='finish'&&summary(t).every(x=>['Absent','Alighted'].includes(x.events.at(-1)?.mark||'')),
          'Account for every rider and confirm everyone has alighted.');
        await repo.change(c,s,id,op);
      }
    }
  }
  check(id,'Record not available at this campus.');
  if (['start','mark','delay','finish','arrive'].includes(op))
    await repo.signal(c,s,id,false);
  await repo.audit(c,s,a,op,id,details);
  return {id};
}
export async function transport(token:string,raw:string,body:unknown,receipt?:Receipt) {
  const op=actions.parse(raw==='sharing'?'position':raw);
  const tripUpload=raw==='position' && token.startsWith('trip_') ?
    z.object({institutionId:uuid,campusId:uuid,profileId:uuid,route:uuid,trip:uuid}).parse(body):undefined;
  const target=op==='schools'?undefined:z.object({institutionId:uuid}).parse(body).institutionId;
  const s=['schools','options','wards'].includes(op)?undefined:z.object({institutionId:uuid,campusId:uuid}).parse(body);
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target,targetCampusId:s?.campusId,
    linkedStudentCampus:target&&['list','journeys'].includes(op)?async(a,id)=>(await school.wards(target,a)).some(w=>w.campusId===id):undefined},tripUpload);
  if (!auth.ok) deny();
  const a=auth.access;
  const rights=access(a,op);
  if(tripUpload && (body as {stop?:boolean}).stop===true){
    return transaction(async c=>{
      await repo.revokeSharing(c,tripUpload,createHash('sha256').update(token).digest('hex'));
      await repo.audit(c,tripUpload,a,'sharing_stop',tripUpload.trip,{});
      return {id:tripUpload.trip};
    });
  }
  if (!target) return {schools:await school.schools(a)};
  if (op==='wards') return {wards:await school.wards(target,a)};
  const student=rights.family?z.object({studentId:uuid}).parse(body).studentId:undefined;
  const {campuses}=await school.options(target,a,student);
  if (!s) return {campuses};
  if (!campuses.some((x:{id:string})=>x.id===s.campusId)||
    !(await resolveFeatureFlag({featureCode:'TRANSPORT_MANAGEMENT',institutionId:target,campusId:s.campusId})).isEnabled) deny();
  if(raw==='sharing'){
    const {route,trip}=z.object({route:uuid,trip:uuid}).parse(body);
    const credential='trip_'+randomBytes(32).toString('hex');
    const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
    return transaction(async c=>{
      await lock(c,s);
      if(!await repo.issue(c,{...s,profileId:a.profileId,route,trip},hash(token),hash(credential)))deny();
      await repo.audit(c,s,a,'sharing',trip,{});
      return {credential};
    });
  }
  return workflowTransaction(receipt,a,c=>execute(c,s,a,op,body,receipt?.recorded));
}
