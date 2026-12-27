import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {hours,within,exceedsRun,travelConflict,subjectTarget,pairsFit} from './teaching-policy.js';
import {SetupConflict} from '../repositories/onboarding.js';
import type {references,availability} from '../repositories/timetable.js';
import {checkPlan,effective,plusDays,publicationIssues,patternDay,working,outsideHours,type Schedule,type Year,type Lesson} from './schedule-rules.js';

const time=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const key=(s:{section:string;subject:string})=>s.section+':'+s.subject;
const bells=z.array(z.object({start:time,end:time}).strict()).min(1).max(20)
  .refine(v=>v.every((p,i)=>p.start<p.end&&(!i||p.start>=v[i-1].end)),'Enter ordered, non-overlapping periods.');
export const generatorSchema=z.object({
  periods:bells,
  custom:z.record(z.string().uuid(),bells).refine(v=>Object.keys(v).length<=1000&&
    new Set(Object.values(v).map(x=>JSON.stringify(x))).size<=12,'Use up to 12 distinct bell schedules.').optional(),
  skipped:z.array(z.object({section:z.string().uuid(),subject:z.string().uuid()}).strict()).max(1000).optional(),
  rooms:z.array(z.string().trim().min(1).max(80)).min(1).max(300)
    .refine(v=>new Set(v.map(x=>x.toLowerCase())).size===v.length,'Use distinct room names.'),
  daily:z.number().int().min(1).max(20),weekly:z.number().int().min(1).max(140),
  targets:z.array(subjectTarget.extend({section:z.string().uuid(),subject:z.string().uuid(),shift:hours.optional()})
    .refine(pairsFit,'Double periods need an even target and at least two per day.'))
    .min(1).max(1000).refine(v=>new Set(v.map(key)).size===v.length&&v.reduce((n,x)=>n+x.count,0)<=4000,
      'Use one target per section and subject, up to 4,000 total periods.')
}).strict();
type Settings=z.infer<typeof generatorSchema>;
type Refs=Awaited<ReturnType<typeof references>>;
type Availability=Awaited<ReturnType<typeof availability>>;
export function validateTargets(settings:Settings,refs:Refs){
  const courses=new Map(refs.sections.map(x=>[x.id,x.course]));
  const mapped=new Set(refs.subjects.map(x=>x.course+':'+x.id));
  if(Object.keys(settings.custom??{}).some(id=>!courses.has(id)))throw new SetupConflict('Choose a section at this campus.');
  for(const t of [...settings.targets,...settings.skipped??[]])if(!mapped.has(courses.get(t.section)+':'+t.subject))
    throw new SetupConflict('Choose mapped subjects in this campus and year.');
}
const overlap=(a:{start:string;end:string},b:{start:string;end:string})=>a.start<b.end&&b.start<a.end;
export function generate(plan:Schedule,year:Year,refs:Refs,availability:Availability,settings:Settings){
  checkPlan(plan,year);
  validateTargets(settings,refs);
  const patterns=new Set(plan.days);
  for(const e of plan.events)if(e.kind==='Working'){
    for(let d=e.from;d<=e.to;d=plusDays(d,1))patterns.add(e.pattern??patternDay(plan,d));
  }
  // Share identical bells, but reserve overlapping rooms and teachers across all shifts.
  const grids=new Map([settings.periods,...Object.values(settings.custom??{})].map(times=>[JSON.stringify(times),times]));
  const windows=[...grids].flatMap(([grid,times])=>[...patterns].flatMap(day=>times.map((p,i)=>({
    ...p,grid,day,period:i+1,active:false,blocked:false,teachers:new Set<string>(),rooms:new Set<string>(),sections:new Set<string>()
  }))));
  const loads=new Map<string,number>(),daily=new Map<string,number>(),frequency=new Map<string,number>();
  const booked=new Map<string,Lesson[]>();
  const externalDaily=new Map<string,number>(),externalWeekly=new Map<string,number>();
  const totals=new Map<string,number>();
  const count=(m:Map<string,number>,k:string)=>m.get(k)??0;
  const inc=(m:Map<string,number>,k:string)=>m.set(k,count(m,k)+1);
  function reserve(l:Lesson){
    const id=l.teacher+l.day;
    booked.set(id,[...booked.get(id)??[],l]);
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
    if(new Date(date).getUTCDay()===1)totals.clear();
    const commitments=availability.others.filter(o=>o.start<=date&&date<=o.end)
      .flatMap(o=>effective(o.published,date)).filter((x):x is Lesson & {substitute:boolean}=>x.kind==='Lesson');
    const dayCounts=new Map<string,number>();
    for(const l of commitments){
      inc(dayCounts,l.teacher);inc(totals,l.teacher);
      externalWeekly.set(l.teacher,Math.max(count(externalWeekly,l.teacher),count(totals,l.teacher)));
    }
    const patternsToday=new Set<number>();
    if(working(plan,date))patternsToday.add(patternDay(plan,date));
    for(const e of plan.events)if(e.kind==='Working'&&e.sections&&e.from<=date&&date<=e.to)
      patternsToday.add(patternDay(plan,date,e.sections[0]));
    const today=windows.filter(w=>patternsToday.has(w.day));
    if(!today.length)continue;
    const block=(x:{teacher:string;start:string;end:string})=>{
      for(const w of today)if(overlap(w,x))w.teachers.add(x.teacher);
    };
    for(const w of today)w.active=within(w,plan.campusHours);
    for(const x of absences)if(x.from<=date&&date<=x.to)block(x);
    for(const x of outsideHours(plan,date,availability.rules))block(x);
    for(const l of commitments){
      for(const pattern of patternsToday){
        const k=l.teacher+pattern;
        externalDaily.set(k,Math.max(count(externalDaily,k),count(dayCounts,l.teacher)));
      }
      for(const w of today)if(travelConflict(w,l,availability.rules?.get(l.teacher)?.travel))w.teachers.add(l.teacher);
    }
    for(const x of effective(plan,date))if(x.kind==='Lesson'&&x.substitute)block(x);
  }
  const eligible=new Set(refs.teachers.map(x=>x.id));
  const byTarget=new Map<string,Set<string>>();
  for(const x of refs.assignments)if(eligible.has(x.teacher)){
    const teachers=byTarget.get(key(x))??new Set<string>();
    teachers.add(x.teacher);byTarget.set(key(x),teachers);
  }
  const tasks=settings.targets.map(t=>({...t,grid:JSON.stringify(settings.custom?.[t.section]??settings.periods),
    teachers:[...(byTarget.get(key(t))??[])].sort(),
    remaining:Math.max(0,t.count-count(frequency,key(t))),reason:''}))
    .sort((a,b)=>a.teachers.length-b.teachers.length||Number(!!b.paired)-Number(!!a.paired)||b.remaining-a.remaining||key(a).localeCompare(key(b)));
  const additions:Lesson[]=[];
  const rooms=settings.rooms.map(name=>({name,id:name.toLowerCase()}));
  let progress=true,budget=3000000;
  while(progress){
    progress=false;
    for(const t of tasks){
      if(!t.remaining||t.reason)continue;
      if(!t.teachers.length){t.reason='No active subject teacher assigned';continue;}
      const size=t.paired?2:1;
      if(t.remaining<size){t.reason='Review the existing single lesson before pairing';continue;}
      if(plan.slots.length+additions.length+size>4000){t.reason='Schedule limit reached';continue;}
      let best:Lesson[]|undefined,score=Infinity,hasPeriod=false,hasRoom=false;
      for(const [i,w] of windows.entries()){
        if(w.grid!==t.grid)continue;
        if(--budget<0)throw new SetupConflict('Generate fewer sections at once.');
        const pair=windows.slice(i,i+size);
        if(pair.length<size||pair.some(x=>x.grid!==t.grid||x.day!==w.day||!x.active||x.blocked||x.sections.has(t.section)||!within(x,t.shift))||
          (size===2&&w.end!==pair[1].start)||count(frequency,key(t)+w.day)+size>(t.perDay??20))continue;
        hasPeriod=true;
        const room=rooms.find(r=>(!t.room||r.id===t.room.toLowerCase())&&pair.every(x=>!x.rooms.has(r.id)));
        if(!room)continue;
        hasRoom=true;
        for(const teacher of t.teachers){
          if(--budget<0)throw new SetupConflict('Too many combinations. Generate fewer sections at once.');
          const week=count(loads,teacher),day=count(daily,teacher+w.day);
          const policy=availability.rules?.get(teacher);
          if(pair.some(x=>x.teachers.has(teacher))||week+size>settings.weekly||day+size>settings.daily||
            week+size+count(externalWeekly,teacher)>(policy?.weekly??Infinity)||
            day+size+count(externalDaily,teacher+w.day)>(policy?.daily??Infinity)||
            exceedsRun([...booked.get(teacher+w.day)??[],...pair],policy?.consecutive))continue;
          const penalty=pair.some(x=>!within(x,t.preferred)||!within(x,policy?.preferred))?500:0;
          const cost=count(frequency,key(t)+w.day)*10000+week*30+day+penalty;
          if(cost>=score)continue;
          score=cost;
          best=pair.map(x=>({kind:'Lesson',id:'',teacher,section:t.section,subject:t.subject,room:room.name,
            period:x.period,day:x.day,start:x.start,end:x.end}));
        }
      }
      if(!best){
        t.reason=!hasPeriod?'Check section hours, daily subject limits and free periods':!hasRoom?'Add an available classroom or check the required room':'Check teacher hours, leave, travel and workload limits or assign another teacher';
        continue;
      }
      for(const l of best){l.id=randomUUID();reserve(l);additions.push(l);t.remaining--;}
      progress=true;
    }
  }
  const proposed={...plan,slots:[...plan.slots,...additions]};
  checkPlan(proposed,year);
  return {additions,unplaced:tasks.filter(t=>t.remaining).map(({section,subject,remaining,reason})=>({section,subject,remaining,reason})),
    loads:refs.teachers.map(t=>({teacher:t.id,weekly:count(loads,t.id),peak:Math.max(...Array.from({length:7},(_,i)=>count(daily,t.id+i)))})),
    issues:publicationIssues(proposed,year,availability.leave,availability.others,availability.rules)};
}
