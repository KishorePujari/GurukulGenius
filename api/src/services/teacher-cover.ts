import type {references,availability} from '../repositories/timetable.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {exceedsRun,travelConflict} from './teaching-policy.js';
import {absent,effective,plusDays,weekday,outsideHours,type Lesson,type Schedule,type Year} from './schedule-rules.js';

type Refs=Awaited<ReturnType<typeof references>>;
type Availability=Awaited<ReturnType<typeof availability>>;
type Change={date:string;slot:string;previous:string;teacher:string|null;reason:string;daily:number;weekly:number};
const monday=(date:string)=>plusDays(date,-((weekday(date)+6)%7));
const overlaps=(a:Lesson,b:Lesson)=>a.start<b.end&&b.start<a.end;

export function recommendCover(plan:Schedule,year:Year,refs:Refs,availability:Availability,from:string,to:string,
  limits:{daily:number;weekly:number}={daily:6,weekly:25}){
  if(from<year.start||to>year.end||from>to||Date.parse(to)-Date.parse(from)>30*86400000)
    throw new SetupConflict('Choose up to 31 days inside the academic year.');
  const byId=new Map(plan.slots.filter((s):s is Lesson=>s.kind==='Lesson').map(l=>[l.id,l]));
  const subject=new Set<string>(),section=new Set<string>();
  for(const x of [...refs.assignments,...byId.values()]){
    subject.add(x.teacher+x.subject);
    section.add(x.teacher+x.section);
  }
  const absences=[...plan.unavailable,...availability.leave];
  const changes:Change[]=[],gaps:{date:string;slot:string;reason:string}[]=[];
  let remaining=1500-plan.cover.length;
  for(let week=monday(from);week<=to;week=plusDays(week,7)){
    const weekly=new Map<string,number>();
    const days=Array.from({length:7},(_,i)=>{
      const date=plusDays(week,i);
      const busy=new Map<string,Lesson[]>(),needs:Lesson[]=[];
      const reserve=(l:Lesson)=>{
        const entries=busy.get(l.teacher)??[];
        entries.push(l);busy.set(l.teacher,entries);
        weekly.set(l.teacher,(weekly.get(l.teacher)??0)+1);
      };
      const external=new Set<string>();
      for(const other of availability.others)if(other.start<=date&&date<=other.end)
        for(const l of effective(other.published,date))if(l.kind==='Lesson'){reserve(l);external.add(l.id);}
      const away=absences.filter(a=>a.from<=date&&date<=a.to);
      away.push(...outsideHours(plan,date,availability.rules));
      if(year.start<=date&&date<=year.end)for(const l of effective(plan,date)){
        if(l.kind!=='Lesson')continue;
        if(date>=from&&date<=to&&absent(away,l,date))needs.push(l);
        else reserve(l);
      }
      return {date,busy,needs,reserve,away,external};
    });
    for(const {date,busy,needs,reserve,away,external} of days){
      const unavailable=new Map<string,typeof away>();
      for(const a of away){
        const list=unavailable.get(a.teacher)??[];
        list.push(a);unavailable.set(a.teacher,list);
      }
      for(const l of needs){
        const original=byId.get(l.id)!;
        if(l.teacher===original.teacher&&!remaining){
          gaps.push({date,slot:l.id,reason:'Substitution limit reached'});continue;
        }
        let best:Change|undefined,score=Infinity;
        for(const {id} of refs.teachers){
          const booked=busy.get(id)??[],load=weekly.get(id)??0;
          const p=availability.rules?.get(id);
          if(id===l.teacher||booked.length>=Math.min(limits.daily,p?.daily??Infinity)||load>=Math.min(limits.weekly,p?.weekly??Infinity)||
            exceedsRun([...booked,l],p?.consecutive)||booked.some(x=>external.has(x.id)?travelConflict(x,l,p?.travel):overlaps(x,l))||
            absent(unavailable.get(id)??[],{...l,teacher:id},date))continue;
          const fit=id===original.teacher?0:subject.has(id+l.subject)?1:section.has(id+l.section)?2:3;
          const cost=fit*10000+load*32+booked.length;
          if(cost>=score)continue;
          score=cost;
          best={date,slot:l.id,previous:l.teacher,teacher:fit===0?null:id,daily:booked.length+1,weekly:load+1,
            reason:['Restore regular teacher','Same subject','Knows this section','General cover: review suitability'][fit]};
        }
        if(!best){gaps.push({date,slot:l.id,reason:'No available teacher within workload limits'});continue;}
        if(l.teacher===original.teacher)remaining--;
        if(!best.teacher)remaining++;
        reserve({...l,teacher:best.teacher??original.teacher});
        changes.push(best);
      }
    }
  }
  return {changes,gaps,limits:{daily:limits.daily,weekly:limits.weekly}};
}

export function coverChanges(previous:Schedule|null,next:Schedule){
  function index(plan:Schedule|null){
    const lessons=new Map(plan?.slots.filter((s):s is Lesson=>s.kind==='Lesson').map(l=>[l.id,l]));
    return new Map(plan?.cover.map(c=>{
      const l=lessons.get(c.slot)!;
      return [c.date+c.slot,{teacher:c.teacher,original:l.teacher,
        signature:JSON.stringify([c.teacher,l.teacher,l.start,l.end,l.section,l.subject,l.room,l.period])}];
    }));
  }
  const before=index(previous),after=index(next),affected=new Set<string>();
  for(const k of new Set([...before.keys(),...after.keys()])){
    const a=before.get(k),b=after.get(k);
    if(a?.signature===b?.signature)continue;
    for(const x of [a,b])if(x){affected.add(x.teacher);affected.add(x.original);}
  }
  return [...affected];
}
