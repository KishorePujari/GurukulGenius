import {z} from 'zod';
import * as repo from '../repositories/year-transition.js';
import * as enrollment from '../repositories/enrollment.js';
import {automatic} from './student-documents.js';
import {SetupConflict} from '../repositories/onboarding.js';
import type {Client} from '../repositories/people-import.js';
import type {TenantAccessProfile} from './tenant-access-service.js';

export const yearActions=['roster','previewYear','commitYear','yearHistory'] as const;
const uuid=z.string().uuid().toLowerCase();
const paging=z.object({page:z.number().int().min(1).max(10000).default(1)});
const identity=z.object({id:uuid,revision:z.string().min(1).max(150)});
const decision=z.union([
  identity.extend({kind:z.literal('Alumni'),cleared:z.literal(true)}).strict(),
  identity.extend({kind:z.enum(['Promoted','Detained']),section:uuid,
    roll:z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9./_-]{0,39}$/)}).strict()
]);
export type Decision=z.infer<typeof decision>;
const plan=z.object({source:uuid,year:uuid.nullable(),reason:z.string().trim().min(3).max(200),
  decisions:z.array(decision).min(1).max(200).refine(rows=>new Set(rows.map(x=>x.id)).size===rows.length,'Duplicate student.')});
const fail=(message:string):never=>{throw new SetupConflict(message);};

export async function yearTransition(c:Client,a:TenantAccessProfile,s:enrollment.Scope,action:string,body:unknown){
  if(action==='yearHistory'){
    const rows=await repo.history(c,s,paging.parse(body).page);
    return {batches:rows.slice(0,25),more:rows.length>25};
  }
  if(action==='roster'){
    const {source,page}=paging.extend({source:uuid}).parse(body);
    if(!(await enrollment.sections(c,s)).some(x=>x.id===source))fail('Choose an active source section.');
    const rows=await repo.roster(c,s,source,page);
    return {students:rows.slice(0,200),more:rows.length>200};
  }
  await enrollment.lock(c,s);
  const id=action==='commitYear'?z.object({batch:uuid,confirmed:z.literal(true)}).parse(body).batch:null;
  const saved=id?await repo.batch(c,s,a.profileId,id):undefined;
  if(id&&!saved)fail('Preview unavailable for this profile and campus.');
  if(saved?.committed_at)return {batch:id,completed:saved.decisions.length};
  if(saved?.expired)fail('Preview expired. Review the batch again.');
  const {source,year,decisions,reason}=plan.parse(saved??body);
  if(decisions.every(d=>d.kind==='Alumni')!==(year===null))
    fail('Choose a destination year only for batches with placements.');
  const sections=await enrollment.sections(c,s);
  const from=sections.find(t=>t.id===source)??fail('Source section unavailable.');
  const targets=sections.filter(t=>t.year===year&&from.start&&t.start&&t.start>from.start);
  const ids=decisions.map(d=>d.id);
  const rows=await repo.roster(c,s,source,1,ids);
  const students=new Map(rows.map(row=>[row.id,row]));
  const {flags,taken}=await repo.conflicts(c,s,ids,year,targets.map(t=>t.id));
  const errors:string[]=[];
  const assigned=new Map<string,number>();
  const review=decisions.map(d=>{
    const st=students.get(d.id),checks=flags.get(d.id);
    if(!st||!checks||st.revision!==d.revision||st.year!==from.year||st.course!==from.courseId)
      return fail('A student or placement changed. Reload the source section.');
    const problem=(message:string)=>errors.push(st.name+': '+message);
    let destination='';
    if(d.kind==='Alumni'){
      if(checks.unpaid||checks.library||checks.transport)problem('Complete fee, library and transport clearance before graduation.');
    }else{
      const target=targets.find(t=>t.id===d.section)??fail('Choose an active destination in a later academic year.');
      destination=target.course+' / '+target.label+' / '+d.roll;
      if(checks.duplicate)problem('Already enrolled in this year.');
      if((target.courseId===from.courseId)!==(d.kind==='Detained'))problem('Retain the same course for detention; choose a different course for promotion.');
      const key=d.section+':'+d.roll;
      if(taken.has(key))problem('Roll number '+d.roll+' is already allocated.');
      taken.add(key);
      const count=(assigned.get(target.id)??0)+1;
      assigned.set(target.id,count);
      if(target.seats!==null&&target.used+count>target.seats)problem('Section capacity exceeded.');
      if(target.planned!=null&&sections.filter(t=>t.offering===target.offering)
        .reduce((sum,t)=>sum+t.used+(assigned.get(t.id)??0),0)>target.planned)problem('Course capacity exceeded.');
    }
    return {name:st.name,admission:st.admission,kind:d.kind,destination};
  });
  if(errors.length)throw new SetupConflict(errors.slice(0,5).join(' ') + (errors.length>5?' Plus '+(errors.length-5)+' more issues.':''));
  if(!id){
    const batch=await repo.save(c,s,a.profileId,source,[from.term,from.course,from.label].join(' / '),
      year,targets[0]?.term??null,decisions,reason);
    await enrollment.audit(c,s,a,'year_preview',batch);
    return {batch,review};
  }
  for(const d of decisions){
    const old=await enrollment.student(c,s,d.id);
    const snapshot={school:old.school,campus:old.campus,name:old.name,admission:old.admission,course:old.course,
      label:old.label,term:old.term,section:source,year:old.year,roll:students.get(d.id)?.roll};
    if(d.kind==='Alumni'){
      await enrollment.place(c,s,d.id,a,false);
      await enrollment.event(c,s,d.id,a,'Alumni',{batch:id,snapshot,reason,cleared:true});
      await automatic(c,s,a,d.id,'exit',snapshot);
    }else{
      const t=targets.find(x=>x.id===d.section)!;
      await enrollment.place(c,s,d.id,a,false,s.campusId,t,d.roll);
      const next={course:t.course,label:t.label,term:t.term,section:t.id,year:t.year,roll:d.roll};
      await enrollment.event(c,s,d.id,a,d.kind,{batch:id,snapshot,reason,next});
      await automatic(c,s,a,d.id,'placement');
    }
  }
  await repo.finish(c,s,id);
  await enrollment.audit(c,s,a,'year_commit',id);
  return {batch:id,completed:decisions.length};
}
