import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {SetupConflict} from '../repositories/onboarding.js';
import type {references,availability} from '../repositories/timetable.js';
import {checkPlan,effective,plusDays,publicationIssues,patternDay,working,outsideHours,type Schedule,type Year,type Lesson} from './schedule-rules.js';

const time=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const key=(s:{section:string;subject:string})=>s.section+':'+s.subject;
export const generatorSchema=z.object({
  periods:z.array(z.object({start:time,end:time}).strict()).min(1).max(20)
    .refine(v=>v.every((p,i)=>p.start<p.end&&(!i||p.start>=v[i-1].end)),'Enter ordered, non-overlapping periods.'),
  rooms:z.array(z.string().trim().min(1).max(80)).min(1).max(300)
    .refine(v=>new Set(v.map(x=>x.toLowerCase())).size===v.length,'Use distinct room names.'),
  daily:z.number().int().min(1).max(20),weekly:z.number().int().min(1).max(140),
  targets:z.array(z.object({section:z.string().uuid(),subject:z.string().uuid(),count:z.number().int().min(1).max(140)}).strict())
    .min(1).max(1000).refine(v=>new Set(v.map(key)).size===v.length&&v.reduce((n,x)=>n+x.count,0)<=4000,
      'Use one target per section and subject, up to 4,000 total periods.')
}).strict();
type Settings=z.infer<typeof generatorSchema>;
type Refs=Awaited<ReturnType<typeof references>>;
type Availability=Awaited<ReturnType<typeof availability>>;
export function validateTargets(settings:Settings,refs:Refs){
  const courses=new Map(refs.sections.map(x=>[x.id,x.course]));
  const mapped=new Set(refs.subjects.map(x=>x.course+':'+x.id));
  for(const t of settings.targets)if(!mapped.has(courses.get(t.section)+':'+t.subject))
    throw new SetupConflict('Choose mapped subjects in this campus and year.');
}
const overlap=(a:{start:string;end:string},b:{start:string;end:string})=>a.start<b.end&&b.start<a.end;
export function generate(plan:Schedule,year:Year,refs:Refs,availability:Availability,settings:Settings){
  checkPlan(plan,year);
  validateTargets(settings,refs);
  if(Date.parse(year.end)-Date.parse(year.start)>550*86400000)throw new SetupConflict('Check the academic year length.');
  const windows=[...new Set(plan.days)].flatMap(day=>settings.periods.map((p,i)=>({
    ...p,day,period:i+1,active:false,blocked:false,teachers:new Set<string>(),rooms:new Set<string>(),sections:new Set<string>()
  })));
  const loads=new Map<string,number>(),daily=new Map<string,number>(),frequency=new Map<string,number>();
  const count=(m:Map<string,number>,k:string)=>m.get(k)??0;
  const inc=(m:Map<string,number>,k:string)=>m.set(k,count(m,k)+1);
  function reserve(l:Lesson){
    inc(loads,l.teacher);inc(daily,l.teacher+l.day);inc(frequency,key(l));inc(frequency,key(l)+l.day);
    for(const w of windows)if(l.day===w.day){
      if(l.period===w.period||overlap(l,w))w.sections.add(l.section);
      if(overlap(l,w)){w.teachers.add(l.teacher);w.rooms.add(l.room.toLowerCase());}
    }
  }
  for(const item of plan.slots){
    if(item.kind==='Lesson')reserve(item);
    else for(const w of windows)if(item.day===w.day&&overlap(item,w))w.blocked=true;
  }
  // Collapse dated constraints into blocked weekly windows before allocating.
  const absences=[...plan.unavailable,...availability.leave];
  for(let date=year.start;date<=year.end;date=plusDays(date,1)){
    if(!working(plan,date))continue;
    const pattern=patternDay(plan,date);
    const today=windows.filter(w=>w.day===pattern);
    if(!today.length)continue;
    const block=(x:{teacher:string;start:string;end:string})=>{
      for(const w of today)if(overlap(w,x))w.teachers.add(x.teacher);
    };
    for(const w of today)w.active=true;
    for(const x of absences)if(x.from<=date&&date<=x.to)block(x);
    for(const x of outsideHours(plan,date))block(x);
    for(const o of availability.others)if(o.start<=date&&date<=o.end)
      for(const x of effective(o.published,date))if(x.kind==='Lesson')block(x);
    for(const x of effective(plan,date))if(x.kind==='Lesson'&&x.substitute)block(x);
  }
  const eligible=new Set(refs.teachers.map(x=>x.id));
  const byTarget=new Map<string,Set<string>>();
  for(const x of refs.assignments)if(eligible.has(x.teacher)){
    const teachers=byTarget.get(key(x))??new Set<string>();
    teachers.add(x.teacher);byTarget.set(key(x),teachers);
  }
  const tasks=settings.targets.map(t=>({...t,teachers:[...(byTarget.get(key(t))??[])].sort(),
    remaining:Math.max(0,t.count-count(frequency,key(t))),reason:''}))
    .sort((a,b)=>a.teachers.length-b.teachers.length||b.remaining-a.remaining||key(a).localeCompare(key(b)));
  const additions:Lesson[]=[];
  const rooms=settings.rooms.map(name=>({name,id:name.toLowerCase()}));
  let progress=true,budget=3000000;
  while(progress){
    progress=false;
    for(const t of tasks){
      if(!t.remaining||t.reason)continue;
      if(!t.teachers.length){t.reason='No active subject teacher assigned';continue;}
      if(plan.slots.length+additions.length>=4000){t.reason='Schedule limit reached';continue;}
      let best:Lesson|undefined,score=Infinity,hasPeriod=false,hasRoom=false;
      for(const w of windows){
        if(!w.active||w.blocked||w.sections.has(t.section))continue;
        hasPeriod=true;
        const room=rooms.find(r=>!w.rooms.has(r.id));
        if(!room)continue;
        hasRoom=true;
        for(const teacher of t.teachers){
          if(--budget<0)throw new SetupConflict('Too many combinations. Generate fewer sections at once.');
          const week=count(loads,teacher),day=count(daily,teacher+w.day);
          if(w.teachers.has(teacher)||week>=settings.weekly||day>=settings.daily)continue;
          const cost=count(frequency,key(t)+w.day)*10000+week*30+day;
          if(cost>=score)continue;
          score=cost;
          best={kind:'Lesson',id:'',teacher,section:t.section,subject:t.subject,room:room.name,
            period:w.period,day:w.day,start:w.start,end:w.end};
        }
      }
      if(!best){
        t.reason=!hasPeriod?'No free section period':!hasRoom?'No free classroom':'Teacher busy, unavailable or at workload limit';
        continue;
      }
      best.id=randomUUID();reserve(best);additions.push(best);t.remaining--;progress=true;
    }
  }
  const proposed={...plan,slots:[...plan.slots,...additions]};
  checkPlan(proposed,year);
  return {additions,unplaced:tasks.filter(t=>t.remaining).map(({section,subject,remaining,reason})=>({section,subject,remaining,reason})),
    loads:refs.teachers.map(t=>({teacher:t.id,weekly:count(loads,t.id),peak:Math.max(...Array.from({length:7},(_,i)=>count(daily,t.id+i)))})),
    issues:publicationIssues(proposed,year,availability.leave,availability.others)};
}
