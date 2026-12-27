import { z } from 'zod';
import { SetupConflict } from '../repositories/onboarding.js';
import { dayRule, effective, type Schedule, type Absence, type Year } from './schedule-rules.js';

const uuid=z.string().uuid();
const label=z.string().trim().min(1).max(80);
const time=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const score=z.number().min(0).max(10000);
export const marks=z.record(uuid,z.union([score,z.literal('Absent'),z.literal('Exempt')]));
export const definition=z.object({
  name:label,type:label,term:label,section:uuid,
  scale:z.array(z.object({min:z.number().min(0).max(100),grade:label.max(12)})).min(1).max(30),
  papers:z.array(z.object({
    subject:uuid,teacher:uuid,component:label,date:z.string().date(),start:time,end:time,room:label,
    max:score.positive(),pass:score,weight:score.positive()
  })).min(1).max(80)
});
type Definition=z.infer<typeof definition>;
export type Scores=z.infer<typeof marks>;
type Paper=Definition['papers'][number];
export type Assessment=Paper & {
  subjectName:string;teacherName:string;marks:Scores;status:'Draft'|'Submitted'|'Approved';
  request?:{reason:string;by:string;student:string;value:Scores[string]};
};
export type Cycle=Omit<Definition,'papers'> & {
  id:string;version:number;state:'Draft'|'Scheduled'|'Published';sectionName:string;
  remarks?:Record<string,string>;publishedAt?:string;
  papers:Assessment[];students:{id:string;name:string;admission?:string}[];results:Record<string,ReturnType<typeof result>>;
};
export function validateCalendar(exam:Definition,year:Year,calendar:Schedule|null,others:(Paper & {section:string})[],leave:Absence[]) {
  if (!exam.scale.some(g=>g.min===0)||new Set(exam.scale.map(g=>g.min)).size!==exam.scale.length)
    throw new SetupConflict('Include a grade starting at zero and use distinct thresholds.');
  const prior=[...others];
  for (const p of exam.papers) {
    if (p.start>=p.end || p.date<year.start || p.date>year.end || p.pass>p.max)
      throw new SetupConflict('Check the year, times and pass marks for '+p.component+'.');
    const rule=calendar&&dayRule(calendar,p.date,exam.section);
    if(rule?.cutoff&&p.end>rule.cutoff)throw new SetupConflict('Exam ends after half-day closing time: '+p.date);
    if (rule && !rule.working) throw new SetupConflict('Non-working day: '+p.date);
    const clash=(a:{start:string;end:string})=>a.start<p.end && p.start<a.end;
    const resource=(a:{room:string;teacher:string})=>a.teacher===p.teacher||a.room.toLowerCase()===p.room.toLowerCase();
    if (prior.some(a=>a.date===p.date && clash(a) && (resource(a)||a.section===exam.section)))
      throw new SetupConflict('Exam conflict on '+p.date+' at '+p.start+'.');
    prior.push({...p,section:exam.section});
    if (calendar && effective(calendar,p.date).some(a=>clash(a)&&(a.kind!=='Lesson'||(a.section!==exam.section&&resource(a)))))
      throw new SetupConflict('Timetable conflict on '+p.date+' at '+p.start+'.');
    if ([...leave,...(calendar?.unavailable||[])].some(a=>a.teacher===p.teacher&&a.from<=p.date&&p.date<=a.to&&clash(a)))
      throw new SetupConflict('Teacher unavailable on '+p.date+'.');
  }
}
export function validateMarks(exam:Cycle,p:Assessment,values:Scores,complete:boolean) {
  const ids=new Set(exam.students.map(s=>s.id));
  for (const [id,v] of Object.entries(values)) {
    if (!ids.has(id)||typeof v==='number'&&(v<0||v>p.max)) throw new SetupConflict('Check the student and marks range.');
  }
  if (complete && (!ids.size||Object.keys(values).length!==ids.size)) throw new SetupConflict('Complete every mark before submission.');
}
export function result(exam:Pick<Definition,'scale'> & {papers:Assessment[]},student:string) {
  let total=0,max=0,weighted=0,weight=0,passed=true;
  const subjects=new Map<string,{name:string;weighted:number;weight:number;passed:boolean}>();
  const percent=(sum:number,w:number)=>w?Math.round(sum/w*10000)/100:null;
  const grade=(n:number)=>[...exam.scale].sort((a,b)=>b.min-a.min).find(g=>g.min<=n)!.grade;
  const rows=exam.papers.map(p=>{
    const value=p.marks[student];
    if (value===undefined) throw new SetupConflict('Missing marks.');
    const row={subject:p.subjectName,component:p.component,value,max:p.max,pass:p.pass};
    const subject=subjects.get(p.subject)??{name:p.subjectName,weighted:0,weight:0,passed:true};
    subjects.set(p.subject,subject);
    if (value==='Exempt') return {...row,grade:'-',status:'Exempt'};
    const points=value==='Absent'?0:value;
    const ok=value!=='Absent'&&points>=p.pass;
    passed=passed&&ok;
    total+=points;max+=p.max;
    weighted+=points/p.max*p.weight;weight+=p.weight;
    subject.weighted+=points/p.max*p.weight;subject.weight+=p.weight;subject.passed&&=ok;
    return {...row,grade:grade(percent(points,p.max)!),status:ok?'Pass':'Fail'};
  });
  const percentage=percent(weighted,weight);
  const breakdown=Array.from(subjects.values(),s=>{
    const percentage=percent(s.weighted,s.weight);
    return {name:s.name,percentage,grade:percentage===null?'-':grade(percentage),
      status:percentage===null?'Exempt':s.passed?'Pass':'Fail'};
  });
  return {rows,breakdown,total:Number(total.toFixed(4)),max:Number(max.toFixed(4)),percentage,
    grade:percentage===null?'-':grade(percentage),status:!weight?'Exempt':passed?'Pass':'Fail'};
}
