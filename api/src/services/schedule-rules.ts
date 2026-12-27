import { z } from 'zod';
import {hours,within,exceedsRun,travelConflict,type Policies} from './teaching-policy.js';
import { SetupConflict } from '../repositories/onboarding.js';

const id=z.string().uuid();
const label=z.string().trim().min(1).max(80);
const time=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const day=z.number().int().min(0).max(6);
const range={from:z.string().date(),to:z.string().date()};
const slot={id,day,start:time,end:time};
export const scheduleSchema=z.object({
  campusHours:hours.optional(),
  days:z.array(day).min(1).max(7),
  teachingHours:z.array(z.object({id,...range,teacher:id,days:z.array(day).min(1).max(7),start:time,end:time}).strict()).max(500).optional(),
  events:z.array(z.object({id,...range,title:label,kind:z.enum(['Holiday','Vacation','Working','Event']),pattern:day.optional(),sections:z.array(id).min(1).max(500).optional(),
    cutoff:time.optional(),category:z.enum(['Emergency','Exam','PTM','Sports','School event']).optional()}).strict()).max(500),
  slots:z.array(z.discriminatedUnion('kind',[
    z.object({...slot,kind:z.literal('Lesson'),section:id,subject:id,teacher:id,room:label,period:z.number().int().min(1).max(20),
      locked:z.boolean().optional()}).strict(),
    z.object({...slot,kind:z.enum(['Break','Assembly']),title:label}).strict()
  ])).max(4000),
  cover:z.array(z.object({date:z.string().date(),slot:id,teacher:id}).strict()).max(1500),
  unavailable:z.array(z.object({id,...range,teacher:id,start:time,end:time}).strict()).max(500)
}).strict();
export type Schedule=z.infer<typeof scheduleSchema>;
export type Slot=Schedule['slots'][number];
export type Lesson=Extract<Slot,{kind:'Lesson'}>;
export type Year={start:string;end:string};
export type Absence={teacher:string;from:string;to:string;start:string;end:string};
export const emptySchedule=():Schedule=>({days:[1,2,3,4,5],events:[],slots:[],cover:[],unavailable:[]});
export const weekday=(date:string)=>new Date(date+'T00:00:00Z').getUTCDay();
export const plusDays=(date:string,n:number)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const contains=(e:{from:string;to:string},d:string)=>e.from<=d && e.to>=d;
const overlaps=(a:{start:string;end:string},b:{start:string;end:string})=>a.start<b.end && b.start<a.end;
type Entry=Schedule['events'][number];
export function applies(e:Entry,section?:string){
  return !e.sections||!!section&&e.sections.includes(section);
}
export function dayRule(plan:Schedule,date:string,section?:string){
  const matching=plan.events.filter(e=>e.kind!=='Event'&&contains(e,date)&&applies(e,section));
  const exception=matching.find(e=>e.category==='Emergency')??matching.find(e=>e.sections)??matching[0];
  const day=weekday(date);
  return {working:exception?exception.kind==='Working':plan.days.includes(day),
    pattern:exception?.pattern??day,cutoff:exception?.cutoff};
}
export const working=(plan:Schedule,date:string,section?:string)=>dayRule(plan,date,section).working;
export const patternDay=(plan:Schedule,date:string,section?:string)=>dayRule(plan,date,section).pattern;
export function effective(plan:Schedule,date:string,sharedSection?:string) {
  const rules=new Map<string,ReturnType<typeof dayRule>>();
  const cover=new Map(plan.cover.filter(c=>c.date===date).map(c=>[c.slot,c.teacher]));
  return plan.slots.filter(s=>{
    const key=s.kind==='Lesson'?s.section:sharedSection??'';
    if(!rules.has(key))rules.set(key,dayRule(plan,date,key));
    const rule=rules.get(key)!;
    return rule.working&&s.day===rule.pattern&&(!rule.cutoff||s.end<=rule.cutoff);
  }).map(s=>s.kind==='Lesson'?
    {...s,teacher:cover.get(s.id)??s.teacher,substitute:cover.has(s.id)}:s).sort((a,b)=>a.start.localeCompare(b.start));
}
export function absent(absences:Absence[],s:Lesson,date:string) {
  return absences.some(a=>a.teacher===s.teacher && contains(a,date) && overlaps(a,s));
}

// A visiting teacher is available only inside the union of their windows.
// Use the actual weekday, even when a make-up day follows another timetable.
export function outsideHours(plan:Schedule,date:string,rules?:Policies):Absence[]{
  const blocked:Absence[]=[];
  const day=weekday(date);
  function exclude(teacher:string,windows:{start:string;end:string}[]){
    let start='00:00';
    for(const w of windows.sort((a,b)=>a.start.localeCompare(b.start))){
      if(start<w.start)blocked.push({teacher,from:date,to:date,start,end:w.start});
      if(start<w.end)start=w.end;
    }
    blocked.push({teacher,from:date,to:date,start,end:'24:00'});
  }
  // A year-specific restriction can narrow but never widen the staff policy.
  for(const [teacher,p] of rules??[]){
    if(p.windows.length)exclude(teacher,p.windows.filter(w=>w.days.includes(day)&&(!w.from||w.from<=date)&&(!w.to||w.to>=date)));
    else if(p.visiting&&!plan.teachingHours?.some(w=>w.teacher===teacher))exclude(teacher,[]);
  }
  if(!plan.teachingHours?.length)return blocked;
  const byTeacher=new Map<string,NonNullable<Schedule['teachingHours']>>();
  for(const rule of plan.teachingHours){
    const windows=byTeacher.get(rule.teacher)??[];
    if(contains(rule,date)&&rule.days.includes(day))windows.push(rule);
    byTeacher.set(rule.teacher,windows);
  }
  for(const [teacher,windows] of byTeacher)exclude(teacher,windows);
  return blocked;
}
function checkYearRange(year:Year) {
  // Bound daily scans while allowing an extended academic year spanning a leap day.
  const days=(Date.parse(year.end)-Date.parse(year.start))/86400000+1;
  if(!Number.isInteger(days)||days<1||days>731)
    throw new SetupConflict('Timetables support up to 731 days. Review the start and end dates in Academic Year Management.');
}
export function checkPlan(plan:Schedule,year:Year) {
  checkYearRange(year);
  if(plan.slots.some(slot=>!within(slot,plan.campusHours)))
    throw new SetupConflict('Move periods and breaks inside campus working hours.');
  if(plan.events.some(e=>e.pattern!==undefined&&e.kind!=='Working'))
    throw new SetupConflict('Only working days can use another weekday timetable.');
  const ids=new Set<string>();
  for (const entry of [...plan.slots,...plan.events,...plan.unavailable,...plan.teachingHours??[]]) {
    if (ids.has(entry.id)) throw new SetupConflict('Duplicate schedule entry.');
    ids.add(entry.id);
    if ('start' in entry && entry.start>=entry.end) throw new SetupConflict('End time must follow start time.');
    if ('from' in entry && (entry.from>entry.to || entry.from<year.start || entry.to>year.end)) {
      throw new SetupConflict('Dates must be ordered and inside the selected academic year.');
    }
  }
  const exceptions=plan.events.filter(e=>e.kind!=='Event').sort((a,b)=>a.from.localeCompare(b.from));
  const through=new Map<string,string>();
  for(const e of plan.events){
    if(e.cutoff&&(e.kind!=='Working'||e.cutoff==='00:00'||plan.campusHours&&
      (e.cutoff<=plan.campusHours.start||e.cutoff>plan.campusHours.end)))
      throw new SetupConflict('Choose a half-day closing time within campus hours.');
    if(e.category&&e.kind!==(e.category==='Emergency'?'Holiday':'Event'))
      throw new SetupConflict('Check calendar category.');
  }
  for(const e of exceptions)for(const section of e.sections??['campus']){
    const key=(e.category==='Emergency'?'emergency:':'normal:')+section;
    if((through.get(key)??'')>=e.from)throw new SetupConflict('Working day and closure dates overlap.');
    through.set(key,e.to);
  }
  const coverKeys=new Set<string>();
  for (const c of plan.cover) {
    const lesson=plan.slots.find(s=>s.id===c.slot);
    const key=c.date+c.slot;
    if (coverKeys.has(key) || c.date<year.start || c.date>year.end || lesson?.kind!=='Lesson' ||
        !effective(plan,c.date).some(s=>s.id===lesson.id) || lesson.teacher===c.teacher) {
      throw new SetupConflict('Choose one different substitute per lesson on a working date.');
    }
    coverKeys.add(key);
  }
  for (const [index,a] of plan.slots.entries()) {
    for (let j=0;j<index;j++) {
      const b=plan.slots[j];
      if (a.day!==b.day) continue;
      if (a.kind==='Lesson' && b.kind==='Lesson' && a.section===b.section && a.period===b.period)
        throw new SetupConflict('This section already has period '+a.period+' on that day.');
      if (!overlaps(a,b)) continue;
      const reason=a.kind!=='Lesson'||b.kind!=='Lesson'?'Campus break or assembly':a.section===b.section?'Section':
        a.teacher===b.teacher?'Teacher':a.room.toLowerCase()===b.room.toLowerCase()?'Room '+a.room:null;
      if (reason) throw new SetupConflict(reason+' conflict at '+a.start+'.');
    }
  }
}
export function publicationIssues(plan:Schedule,year:Year,leave:Absence[],others:{published:Schedule;start:string;end:string}[],rules?:Policies) {
  const issues:string[]=[];
  const week=new Map<string,number>();
  const localThisWeek=new Set<string>();
  checkYearRange(year);
  for (let date=year.start;date<=year.end && issues.length<12;date=plusDays(date,1)) {
    const occupied=new Map<string,Lesson[]>();
    if(weekday(date)===1){week.clear();localThisWeek.clear();}
    const external=new Set<string>();
    const occupiedRooms=new Map<string,Lesson[]>();
    const unavailable=[...leave,...plan.unavailable,...outsideHours(plan,date,rules)];
    for (const schedule of [...others.filter(o=>o.start<=date && date<=o.end).map(o=>o.published),plan]) {
      for (const slot of effective(schedule,date)) {
        if (slot.kind!=='Lesson') continue;
        if(schedule===plan){
          const room=slot.room.toLowerCase(),bookings=occupiedRooms.get(room)??[];
          if(bookings.some(b=>overlaps(slot,b)))issues.push(date+': room conflict for '+slot.room+'.');
          bookings.push(slot);occupiedRooms.set(room,bookings);
        }
        const prior=occupied.get(slot.teacher)||[];
        const count=(week.get(slot.teacher)??0)+1;
        week.set(slot.teacher,count);
        if(schedule!==plan){
          external.add(slot.id);
          if(localThisWeek.has(slot.teacher)&&count>(rules?.get(slot.teacher)?.weekly??Infinity))
            issues.push(date+': teacher weekly workload exceeded across campuses.');
        }
        if (schedule===plan) {
          localThisWeek.add(slot.teacher);
          const p=rules?.get(slot.teacher);
          if(p&&(prior.length>=(p.daily??Infinity)||count>(p.weekly??Infinity)||exceedsRun([...prior,slot],p.consecutive)))
            issues.push(date+' '+slot.start+': teacher workload limit exceeded.');
          if(p?.travel&&prior.some(x=>external.has(x.id)&&travelConflict(x,slot,p.travel)))
            issues.push(date+' '+slot.start+': allow more travel time between campuses.');
          if (absent(unavailable,slot,date)) issues.push(date+' '+slot.start+' | Period '+slot.period+': teacher unavailable. Assign cover.');
          if (prior.some(p=>overlaps(p,slot))) issues.push(date+' '+slot.start+': teacher already scheduled.');
        }
        prior.push(slot);
        occupied.set(slot.teacher,prior);
      }
    }
  }
  return issues;
}
