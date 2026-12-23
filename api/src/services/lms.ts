import * as groups from './student-groups.js';
import * as events from './events.js';
import * as ptm from './parent-meetings.js';
import * as journey from './reading-journey.js';
import {entry} from './portfolio.js';
import * as portfolios from '../repositories/portfolio.js';
import {skill,reflection,assessment} from './life-skills.js';
import {assist,request} from './learning-assistant.js';
import {z} from 'zod';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {env} from '../config.js';
import {AccessDenied} from './timetable.js';
import {academicScope} from './planning.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile as Actor} from './tenant-access-service.js';
import type {Client} from '../repositories/people-import.js';
import * as school from '../repositories/timetable.js';
import {choose,learningPath,mastery} from './learning-path.js';
import * as repo from '../repositories/lms.js';

const uuid=z.string().uuid().transform(v=>v.toLowerCase());
const actions=z.enum(['schools','wards','options','list','material','question','test','publish','archive','open','complete','submit','progress','tutor','journey','practise','skill','reflect','pending','review','assess','portfolio','entry','shareEntry','archiveEntry',...ptm.actions,...events.actions,...groups.actions]);
const title=z.string().trim().min(1).max(140),topic=z.string().trim().min(1).max(80);
const kind=z.enum(['Assessment','Practice','Diagnostic','Adaptive']);
const option=z.string().trim().min(1).max(300);
export const question=z.object({topic,kind:kind.exclude(['Adaptive']),difficulty:z.enum(['Foundation','Standard','Advanced']),
  prompt:z.string().trim().min(1).max(1000),choices:z.array(option).min(2).max(6),correct:z.number().int().min(0),
  explanation:z.string().trim().max(800).default('')})
  .refine(q=>q.correct<q.choices.length&&new Set(q.choices.map(v=>v.toLowerCase())).size===q.choices.length,
    'Use distinct choices and select a valid answer.');
export type Question=z.infer<typeof question>;
const link=z.string().trim().max(2048).url().refine(v=>{
  try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}
},'Use an HTTPS link without credentials.');
export const material=z.object({title,topic,kind:z.enum(['Reading','Worksheet','Document','Video']),
  text:z.string().trim().min(1).max(20000),url:link.optional()})
  .refine(p=>!['Document','Video'].includes(p.kind)||!!p.url,'A direct HTTPS link is required.');
const test=z.object({title,topic,kind,due:z.string().datetime().optional(),
  ids:z.array(uuid).min(1).max(50).refine(v=>new Set(v).size===v.length,'Choose each question once.')});
function deny():never{throw new AccessDenied('Learning unavailable for this class or profile.');}
function check(ok:unknown,message:string):asserts ok{if(!ok)throw new SetupConflict(message);}
export function rights(a:Actor){
  const has=(p:string)=>a.permissions.includes('lms.'+p);
  if(!has('view')||a.disabledFeatures.has('LMS'))deny();
  const family=['PARENT','STUDENT'].includes(a.roleCode);
  return {family,content:!family&&has('content.manage'),quiz:!family&&has('quiz.manage'),
    report:!family&&has('report.view'),attempt:a.roleCode==='STUDENT'&&has('attempt')};
}
export function grade(questions:Question[],answers:number[],practice:boolean){
  check(answers.length===questions.length&&answers.every((v,i)=>Number.isInteger(v)&&v>=0&&v<questions[i].choices.length),
    'Answer every question once.');
  const correct=questions.map((q,i)=>q.correct===answers[i]);
  return {score:correct.filter(Boolean).length,total:questions.length,
    feedback:practice?questions.map((q,i)=>({prompt:q.prompt,correct:correct[i],answer:q.choices[q.correct],explanation:q.explanation})):undefined};
}
export async function execute(c:Client,s:school.Scope,a:Actor,action:z.infer<typeof actions>,body:unknown){
  const x=rights(a);
  const child=x.family?z.object({studentId:uuid}).parse(body).studentId:undefined;
  if(child&&!(await school.wards(s.institutionId,a,c)).some(w=>w.studentId===child&&w.campusId===s.campusId))deny();
  const tutor=a.roleCode==='STUDENT'&&a.permissions.includes('lms.ai_tutor.use');
  if(action==='tutor'&&!tutor)deny();
  const portfolio=a.permissions.includes('lms.portfolio.view');
  const managePortfolio=portfolio&&!x.family&&a.permissions.includes('lms.portfolio.manage');
  const changeEntry=['entry','shareEntry','archiveEntry'].includes(action);
  if((changeEntry&&!managePortfolio)||(action==='portfolio'&&!portfolio))deny();
  const skills=!x.family&&a.permissions.includes('lms.life_skills.manage');
  if(['skill','pending','review','assess'].includes(action)&&!skills)deny();
  const attempt=action==='reflect'||action==='submit'||action==='complete'||action==='practise';
  if(attempt&&!x.attempt||action==='material'&&!x.content||['test','question'].includes(action)&&!x.quiz)deny();
  if(!['list','open','progress','journey','pending','review','portfolio','meetings','events','eventRoster','groups'].includes(action))await repo.writable(c,s,env.DEMO_INSTITUTION_CODE);
  const {year,today,mine,sections,subjects,section,subject}=await academicScope(c,s,a,body,child,action!=='list',false);
  const teachers=[...new Set(mine.filter(m=>m.section===section&&m.subject===subject).map(m=>m.teacher))];
  const base={groupAccess:groups.rights(a),eventAccess:events.rights(a),eventYear:{start:year.start,end:year.end,today},ptm:teachers.length?ptm.participant(a):null,sections,subjects,section,subject,access:x,skills,portfolio,managePortfolio};
  if(!section||!subject)return base;
  const ctx={institutionId:s.institutionId,campusId:s.campusId,yearId:s.yearId,section,subject};
  if(child&&!await repo.enrollment(c,ctx,child,attempt||action==='tutor'))deny();
  if(groups.actions.some(op=>op===action))return groups.execute(c,ctx,a,action,body,child,year,today);
  if(events.actions.some(op=>op===action))return events.execute(c,ctx,a,action,body,child,subjects.map(r=>r.id),year,today);
  if(ptm.actions.some(op=>op===action)){
    const planning=a.permissions.includes('planning.view')&&!a.disabledFeatures.has('ACADEMIC_PLANNING')&&
      (await resolveFeatureFlag({institutionId:s.institutionId,campusId:s.campusId,featureCode:'ACADEMIC_PLANNING'})).isEnabled;
    return ptm.meetings(c,ctx,a,action,body,child,teachers,year,planning);
  }
  if(action==='portfolio'||changeEntry){
    const student=child??z.object({student:uuid}).parse(body).student;
    if(!child&&!await repo.enrollment(c,ctx,student,changeEntry))deny();
    const key=env.STUDENT_PII_SECRET;
    check(key.trim().length>=32,'Configure student data protection before using portfolios.');
    if(action==='portfolio'){
      const allowed=subjects.map(r=>r.id);
      const [person]=await portfolios.roster(c,ctx,student);
      if(!person)deny();
      const entries=await portfolios.entries(c,ctx,student,allowed,managePortfolio?a.profileId:null,key);
      const development=await portfolios.development(c,ctx,student,allowed);
      await repo.audit(c,ctx,a,action,student);
      return {person,entries,development,start:year.start,end:year.end};
    }
    let id:string;
    if(action==='entry'){
      const p=entry.parse(body);
      check(p.occurred>=year.start&&p.occurred<=year.end,'Choose a date in this academic year.');
      id=await portfolios.create(c,ctx,student,a.profileId,p,key);
    }else{
      id=z.object({id:uuid}).parse(body).id;
      check(await portfolios.transition(c,ctx,student,id,a.profileId,action==='shareEntry'),
        'Entry unavailable or already changed. Reopen the portfolio.');
    }
    await repo.audit(c,ctx,a,action,id);
    return {id};
  }
  async function readings(student:string,items:Awaited<ReturnType<typeof repo.list>>){
    const summaries=new Map((await repo.readingSummary(c,ctx,student)).map((r:{item:string})=>[r.item,r]));
    for(const r of items)if(r.kind==='Reading')r.reading=summaries.get(r.id);
  }
  async function path(student:string,items:Awaited<ReturnType<typeof repo.list>>){
    return learningPath(mastery(await repo.evidence(c,ctx,student)),items);
  }
  if(action==='progress'){
    if(!x.report)deny();
    const {student}=z.object({student:uuid}).parse(body);
    if(!await repo.enrollment(c,ctx,student,false))deny();
    await repo.audit(c,ctx,a,action,student);
    const items=await repo.list(c,ctx,student,false,false);
    await readings(student,items);
    return {items,path:await path(student,items)};
  }
  if(action==='list'){
    const items=await repo.list(c,ctx,child,x.content,x.quiz,skills);
    if(child)await readings(child,items);
    const bank=x.quiz?await repo.bank(c,ctx):[];
    const progress=x.report?await repo.progress(c,ctx):[];
    const roster=portfolio&&!x.family&&!x.report?await portfolios.roster(c,ctx):undefined;
    return {...base,roster,tutor,items,bank,progress,path:child?await path(child,items):[]};
  }
  async function saved(id:string){
    await repo.audit(c,ctx,a,action,id);
    return {id};
  }
  if(action==='skill'){
    const p=skill.parse(body);
    return saved(await repo.create(c,ctx,a.profileId,{...p,kind:'LifeSkill'},p));
  }
  if(action==='material'){
    const p=material.parse(body);
    if(p.kind==='Reading'){
      const {language,glossary,checks}=journey.settings.parse(body);
      if(checks.length&&!x.quiz)deny();
      const comprehension=checks.length?(await repo.bank(c,ctx,checks)).map(b=>b.question):[];
      check(comprehension.length===checks.length&&new Set(checks).size===checks.length&&
        comprehension.every(q=>q.kind==='Practice'),'Choose distinct practice questions from this subject.');
      const words=journey.vocabulary(p.text,glossary);
      return saved(await repo.create(c,ctx,a.profileId,p,{text:p.text,url:p.url,language,words,comprehension}));
    }
    return saved(await repo.create(c,ctx,a.profileId,p,{text:p.text,url:p.url}));
  }
  if(action==='question')return saved(await repo.question(c,ctx,a.profileId,question.parse(body)));
  if(action==='test'){
    const p=test.parse(body);
    check(!p.due||Date.parse(p.due)>Date.now(),'Choose a future deadline.');
    const questions=(await repo.bank(c,ctx,p.ids)).map(r=>r.question);
    check(questions.length===p.ids.length&&questions.every(q=>q.kind===(p.kind==='Adaptive'?'Practice':p.kind)),'Choose questions from the matching bank.');
    if(p.kind==='Adaptive')check(new Set(questions.map(q=>q.prompt.trim().toLowerCase().replace(/\s+/g,' '))).size===questions.length,
      'Choose distinct practice prompts.');
    return saved(await repo.create(c,ctx,a.profileId,p,{questions}));
  }
  const {id}=z.object({id:uuid}).parse(body);
  const edit=action==='publish'||action==='archive';
  const item=await repo.item(c,ctx,id,edit);
  if(!item)deny();
  const quiz=kind.safeParse(item.kind).success,manager=item.kind==='LifeSkill'?skills:quiz?x.quiz:x.content;
  if(action==='tutor'){
    if(!child||item.kind==='LifeSkill'||quiz||item.state!=='Published'||!item.body.text?.trim())deny();
    const input=request.parse(body);
    const topics=mastery(await repo.evidence(c,ctx,child));
    const current=topics.find(t=>t.key===item.topic.trim().toLowerCase().replace(/\s+/g,' '));
    const visit=await repo.tutorVisit(c,ctx,child,id);
    await repo.audit(c,ctx,a,action,id);
    const context={...input,visit,lesson:String(item.body.text),topic:String(item.topic),
      grade:sections.find(r=>r.id===section)!.name,subject:subjects.find(r=>r.id===subject)!.name,
      difficulty:current?.difficulty??'Standard',correct:current?.correct??0,total:current?.total??0,
      recentMisses:Array.from(current?.recent.values()??[]).slice(-3).filter(v=>!v).length};
    return ()=>assist(context);
  }
  if(edit){
    if(!manager)deny();
    check(action==='publish'?item.state==='Draft'&&!item.expired:item.state!=='Archived','Item changed or expired. Refresh first.');
    await repo.state(c,ctx,id,action==='publish'?'Published':'Archived');
    return saved(id);
  }
  if(item.state!=='Published'&&!(action==='open'&&manager&&item.state==='Draft'))deny();
  if(item.kind==='LifeSkill'){
    const p=skill.parse(item.body);
    const key=env.STUDENT_PII_SECRET;
    const {correct,explanation,...activity}=p;
    if(action==='pending'){
      await repo.audit(c,ctx,a,action,id);
      return {students:await repo.pending(c,ctx,id)};
    }
    if(action==='open'&&!child)return skills?p:activity;
    check(key.trim().length>=32,'Configure student data protection before using reflections.');
    if(action==='reflect'&&child){
      const answer=reflection.parse(body);
      check(!await repo.attempts(c,ctx,child,id),'Activity already submitted.');
      await repo.reflect(c,ctx,child,id,answer.choice,answer.reflection,answer.choice===correct,key);
      await repo.record(c,ctx,child,id,1);
      await saved(id);
      return {correct,explanation};
    }
    if(!['review','assess','open'].includes(action))deny();
    const student=child??z.object({student:uuid}).parse(body).student;
    if(!child&&!await repo.enrollment(c,ctx,student,action==='assess'))deny();
    if(action==='assess'){
      const {ratings,feedback}=assessment.parse(body);
      check(await repo.assess(c,ctx,student,id,ratings,feedback,a.profileId,key),'No pending response. Refresh first.');
      await repo.audit(c,ctx,a,action,student);
      return {id};
    }
    const response=await repo.skillResponse(c,ctx,student,id,key,a.roleCode!=='PARENT');
    if(!child)await repo.audit(c,ctx,a,action,student);
    return response?{...p,response}:activity;
  }
  if(['reflect','review','pending','assess'].includes(action))deny();
  if(action==='journey'||action==='practise'){
    if(item.kind!=='Reading'||!child||item.state!=='Published')deny();
    const {text,language='en-IN',words=journey.vocabulary(text,[]),comprehension=[]}=item.body;
    const prior=await repo.reading(c,ctx,child,id);
    const state:ReturnType<typeof journey.initial>=prior?.progress??journey.initial(words.length);
    if(await repo.attempts(c,ctx,child,id))state.percent=100;
    const revision=prior?.revision??0;
    if(action==='journey')return {revision,text,language,words,state,order:journey.queue(state),
      checks:comprehension.map(({prompt,choices}:Question)=>({prompt,choices}))};
    check(z.object({revision:z.number().int().nonnegative()}).parse(body).revision===revision,
      'Reading progress changed. Reopen the passage.');
    const input=journey.activity.parse(body);
    let results;
    if(input.exercise==='spell')results=journey.spell(state,words,input.spellings,revision);
    if(input.exercise==='check'){
      const result=grade(comprehension,input.answers,true);
      state.comprehension=result.score+' / '+result.total;
      results=result.feedback;
    }
    if(input.exercise==='bookmark'){
      state.percent=Math.max(state.percent,input.percent);
      if(state.percent===100&&!await repo.attempts(c,ctx,child,id))await repo.record(c,ctx,child,id,1);
    }
    await repo.track(c,ctx,child,id,state);
    await saved(id);
    return {state,results,revision:revision+1};
  }
  const questions:Question[]=item.body.questions;
  const adaptive=item.kind==='Adaptive',practice=adaptive||item.kind==='Practice';
  async function round(student:string){
    return choose(questions,mastery(await repo.evidence(c,ctx,student)));
  }
  if(action==='open'){
    if(!quiz)return {text:item.body.text,url:item.body.url};
    if(!manager&&!x.attempt)deny();
    if(!manager)check(!item.expired,'Assessment closed.');
    const indices=adaptive&&child?await round(child):undefined;
    const selected=indices?indices.map(i=>questions[i]):questions;
    return {round:indices,questions:selected.map(({prompt,choices})=>({prompt,choices}))};
  }
  if(!attempt||!child||item.state!=='Published'||quiz!==(action==='submit'))deny();
  const previous=await repo.attempts(c,ctx,child,id);
  check(!item.expired&&previous<(practice?10:1),'Closed or attempt limit reached.');
  if(!quiz){
    await repo.record(c,ctx,child,id,1);
    return saved(id);
  }
  const p=z.object({round:z.array(z.number().int()).max(5).optional(),previous:z.number().int().nonnegative(),answers:z.array(z.number().int()).max(50)}).parse(body);
  check(previous===p.previous,'Attempt already submitted. Refresh before retrying.');
  const indices=adaptive?await round(child):undefined;
  if(indices)check(JSON.stringify(indices)===JSON.stringify(p.round),'Practice changed. Reopen the test.');
  const result=grade(indices?indices.map(i=>questions[i]):questions,p.answers,practice);
  await repo.record(c,ctx,child,id,previous+1,result.score,p.answers,indices);
  await saved(id);
  return {...result,path:await path(child,await repo.list(c,ctx,child,false,false))};
}

export async function lms(token:string,raw:string,body:unknown){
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
  if(!campus)return {campuses:options.campuses,years:options.years};
  const s={institutionId:target,campusId:campus};
  if(!options.campuses.some((c:{id:string})=>c.id===campus)||
    !(await resolveFeatureFlag({...s,featureCode:'LMS'})).isEnabled)deny();
  const {yearId}=z.object({yearId:uuid}).parse(body);
  const result=await transaction(c=>execute(c,{...s,yearId},a,action,body));
  // Model generation must not hold a connection or student row lock.
  return typeof result==='function'?result():result;
}
