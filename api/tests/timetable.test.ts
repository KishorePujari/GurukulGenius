import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { checkPlan, effective, emptySchedule, publicationIssues, working, type Lesson } from '../src/services/schedule-rules.js';
import { allowed } from '../src/services/timetable.js';
import {catalogAccess} from '../src/services/masters-service.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';
import {coverChanges,recommendCover} from '../src/services/teacher-cover.js';
import {generate,generatorSchema} from '../src/services/timetable-generator.js';

const date='2026-04-06';
test('academic catalog permissions do not grant access to other catalogs',()=>{
  const actor={permissions:['courses.manage'],isCompanyRole:false,disabledFeatures:new Set<string>()} as TenantAccessProfile;
  assert.deepEqual(catalogAccess(actor,'courses'),{view:true,manage:true});
  assert.deepEqual(catalogAccess(actor,'subjects'),{view:false,manage:false});
  assert.deepEqual(catalogAccess(actor,'boards'),{view:false,manage:false});
  actor.permissions=['academics.manage'];
  assert.deepEqual(catalogAccess(actor,'subjects'),{view:true,manage:false});
  actor.permissions=['masters.manage'];
  assert.deepEqual(catalogAccess(actor,'subjects'),{view:true,manage:true});
  actor.disabledFeatures.add('ACADEMICS_MANAGEMENT');
  assert.deepEqual(catalogAccess(actor,'subjects'),{view:false,manage:false});
});
const year={start:date,end:'2026-04-12'};
test('visiting teachers: actual day, full period containment, dates and leave override',()=>{
  const {refs,settings,teacher,subject,section}=fixture();
  const slot={...lesson(),teacher,subject,section};
  const hours={id:randomUUID(),teacher,days:[1],from:date,to:year.end,start:'09:00',end:'09:45'};
  const plan={...emptySchedule(),slots:[slot],teachingHours:[hours]};
  assert.deepEqual(publicationIssues(plan,year,[],[]),[]);
  hours.start='09:01';
  assert.match(publicationIssues(plan,year,[],[])[0],/unavailable/);
  hours.start='09:00';
  hours.from='2026-04-07';
  assert.equal(publicationIssues(plan,year,[],[]).length,1);
  hours.from=date;
  plan.events.push({id:randomUUID(),kind:'Working',pattern:1,title:'Make-up',from:'2026-04-11',to:'2026-04-11'});
  assert.match(publicationIssues(plan,year,[],[])[0],/2026-04-11/);
  plan.events=[];
  const leave=[{teacher,from:date,to:date,start:'09:20',end:'09:30'}];
  assert.equal(publicationIssues(plan,year,leave,[]).length,1);
  const substitute=refs.teachers[1].id;
  plan.teachingHours.push({...hours,id:randomUUID(),teacher:substitute,start:'16:00',end:'19:00'});
  assert.equal(recommendCover(plan,year,refs,{leave,others:[]},date,date).gaps.length,1);
  plan.teachingHours.push({...hours,id:randomUUID(),teacher:substitute});
  assert.equal(recommendCover(plan,year,refs,{leave,others:[]},date,date).changes[0].teacher,substitute);
  plan.slots=[];
  const generated=generate(plan,year,refs,{leave:[],others:[]},settings);
  assert.deepEqual(generated.additions.map(x=>x.day),[1]);
  assert.equal(generated.unplaced[0].remaining,4);
});
test('a working Saturday can follow Monday lessons with cover on the actual date',()=>{
  const saturday='2026-04-11',slot=lesson(),teacher=randomUUID();
  const plan=emptySchedule();
  plan.slots.push(slot);
  plan.events.push({id:randomUUID(),kind:'Working',title:'Make-up',from:saturday,to:saturday,pattern:1});
  plan.cover.push({date:saturday,slot:slot.id,teacher});
  checkPlan(plan,year);
  assert.equal((effective(plan,saturday)[0] as Lesson).teacher,teacher);
  assert.equal((effective(plan,date)[0] as Lesson).teacher,slot.teacher);
  plan.events[0].kind='Event';
  assert.throws(()=>checkPlan(plan,year),/working days/);
});
test('cover distributes lessons, honors limits, and excludes busy staff at another campus',()=>{
  const {refs,teacher,section,subject}=fixture();
  const a={...lesson(),teacher,section,subject};
  const b={...a,id:randomUUID(),period:2,start:'10:00',end:'10:45'};
  const c={...b,id:randomUUID(),period:3,start:'11:00',end:'11:45'};
  const spare=randomUUID();
  refs.teachers.push({id:spare,name:'Other'});
  const plan={...emptySchedule(),slots:[a,b,c]};
  const leave=[{teacher,from:date,to:date,start:'00:00',end:'24:00'}];
  const others=[{...year,published:{...emptySchedule(),slots:[{...a,teacher:spare}]}}];
  const out=recommendCover(plan,year,refs,{leave,others},date,date,{daily:2,weekly:2});
  assert.deepEqual(out.changes.map(x=>x.teacher),[refs.teachers[1].id,refs.teachers[1].id,spare]);
  const capped=recommendCover(plan,year,refs,{leave,others},date,date,{daily:1,weekly:1});
  assert.equal(capped.gaps.length,2);
  assert.equal(plan.cover.length,0);
  assert.throws(()=>recommendCover(plan,year,refs,{leave,others},date,'2026-06-01'));
});
test('cover restores available regular teacher, preserves valid cover, and detects cancellation',()=>{
  const {refs,teacher,section,subject}=fixture();
  const a={...lesson(),teacher,section,subject},sub=refs.teachers[1].id;
  const plan={...emptySchedule(),slots:[a],cover:[{date,slot:a.id,teacher:sub}]};
  const leave=[{teacher:sub,from:date,to:date,start:'08:00',end:'12:00'}];
  assert.equal(recommendCover(plan,year,refs,{leave,others:[]},date,date).changes[0].teacher,null);
  assert.deepEqual(recommendCover(plan,year,refs,{leave:[],others:[]},date,date).changes,[]);
  assert.deepEqual(coverChanges(plan,plan),[]);
  assert.deepEqual(new Set(coverChanges(plan,{...plan,cover:[]})),new Set([teacher,sub]));
  const replacement=randomUUID();
  assert.deepEqual(new Set(coverChanges(plan,{...plan,cover:[{date,slot:a.id,teacher:replacement}]})),new Set([teacher,sub,replacement]));
});
function fixture(){
  const {section,subject,teacher}=lesson(),course=randomUUID();
  const teachers=[teacher,randomUUID()].map(id=>({id,name:id}));
  const refs={sections:[{id:section,name:'A',course}],subjects:[{id:subject,name:'Math',course}],teachers,
    assignments:teachers.map(t=>({teacher:t.id,section,subject}))};
  const settings={rooms:['Lab'],periods:[{start:'09:00',end:'09:45'}],daily:1,weekly:2,targets:[{section,subject,count:5}]};
  return {refs,settings,section,subject,teacher};
}
test('extended academic years support generation and conflict checks through the final day',()=>{
  const extended={start:'2025-06-01',end:'2027-05-31'};
  const {refs,settings}=fixture();
  const plan=emptySchedule();
  assert.deepEqual(publicationIssues(plan,extended,[],[]),[]);
  assert.equal(generate(plan,extended,refs,{leave:[],others:[]},settings).additions.length,4);
  const slot=lesson();
  plan.slots.push(slot);
  const leave=[{teacher:slot.teacher,from:extended.end,to:extended.end,start:slot.start,end:slot.end}];
  assert.match(publicationIssues(plan,extended,leave,[])[0],/2027-05-31.*unavailable/);
  checkPlan(plan,{start:'2023-06-01',end:'2025-05-31'});
  const excessive={start:'2023-06-01',end:'2025-06-01'};
  assert.throws(()=>publicationIssues(plan,excessive,[],[]),/731 days/);
  assert.throws(()=>generate(plan,excessive,refs,{leave:[],others:[]},settings),/731 days/);
});
test('generator balances existing and new lessons, counts limits and avoids duplicates',()=>{
  const {refs,settings}=fixture();
  const plan=emptySchedule();
  const first=generate(plan,year,refs,{leave:[],others:[]},settings);
  assert.deepEqual(first.loads.map(t=>t.weekly),[2,2]);
  assert.equal(first.unplaced[0].remaining,1);
  assert.equal(plan.slots.length,0);
  plan.slots=first.additions;
  assert.equal(generate(plan,year,refs,{leave:[],others:[]},settings).additions.length,0);
});
test('generator avoids occupied rooms, assemblies, leave and published conflicts',()=>{
  const {refs,settings,teacher}=fixture();
  refs.assignments=refs.assignments.slice(0,1);
  const plan=emptySchedule();
  plan.slots=[{...lesson(),room:'LAB'},{kind:'Assembly',id:randomUUID(),title:'Meet',day:2,...settings.periods[0]}];
  const leave=[{teacher,from:'2026-04-08',to:'2026-04-08',...settings.periods[0]}];
  const others=[{...year,published:{...emptySchedule(),slots:[{...lesson(),day:4,teacher}]}}];
  const out=generate(plan,year,refs,{leave,others},settings);
  assert.deepEqual(out.additions.map(x=>x.day),[5]);
  assert.deepEqual(out.issues,[]);
  settings.rooms.push('Other');
  assert.deepEqual(generate(plan,year,refs,{leave,others},settings).additions.map(x=>x.day),[1,5]);
});
test('generator rejects foreign targets and invalid settings, never substitutes an unassigned teacher',()=>{
  const {refs,settings}=fixture();
  refs.assignments=[];
  assert.match(generate(emptySchedule(),year,refs,{leave:[],others:[]},settings).unplaced[0].reason,/assigned/);
  assert.throws(()=>generatorSchema.parse({...settings,rooms:['Lab','lab']}));
  assert.throws(()=>generatorSchema.parse({...settings,periods:[...settings.periods,...settings.periods]}));
  settings.targets[0].section=randomUUID();
  assert.throws(()=>generate(emptySchedule(),year,refs,{leave:[],others:[]},settings),/mapped/);
});
test('staff windows intersect draft windows; no unrestricted visits; manual and cover recheck',()=>{
  const {refs,teacher,settings,section,subject}=fixture();
  refs.assignments=refs.assignments.slice(0,1);
  const plan=emptySchedule();
  const window={days:[1],start:'09:00',end:'10:00'};
  const rules=new Map([[teacher,{windows:[],visiting:true}]]) as import('../src/services/teaching-policy.js').Policies;
  const availability={rules,leave:[],others:[]};
  assert.equal(generate(plan,year,refs,availability,settings).additions.length,0);
  rules.set(teacher,{windows:[window]});
  assert.deepEqual(generate(plan,year,refs,availability,settings).additions.map(l=>l.day),[1]);
  plan.teachingHours=[{...window,days:[2],id:randomUUID(),teacher,from:date,to:year.end}];
  assert.equal(generate(plan,year,refs,availability,settings).additions.length,0);
  plan.slots=[{...lesson(),teacher,section,subject}];
  assert.match(publicationIssues(plan,year,[],[],rules)[0],/unavailable/);
  rules.set(refs.teachers[1].id,{windows:[],visiting:true});
  assert.equal(recommendCover(plan,year,refs,availability,date,date).gaps.length,1);
});
test('paired lessons respect campus, shift, travel, lab and personal limits',()=>{
  const {refs,teacher,settings,section,subject}=fixture();
  refs.assignments=refs.assignments.slice(0,1);
  const plan=emptySchedule();
  plan.days=[1];
  const rules=new Map([[teacher,{windows:[],consecutive:2,travel:30}]]);
  const config=generatorSchema.parse({...settings,daily:2,rooms:['101','Lab'],
    periods:[...settings.periods,{start:'09:45',end:'10:30'}],
    targets:[{section,subject,count:2,paired:true,room:'Lab',shift:{start:'09:00',end:'11:00'}}]});
  const run=()=>generate(plan,year,refs,{rules,leave:[],others:[]},config);
  assert.deepEqual(run().additions.map(x=>x.room),['Lab','Lab']);
  rules.get(teacher)!.consecutive=1;
  assert.equal(run().additions.length,0);
  rules.get(teacher)!.consecutive=2;
  plan.campusHours={start:'09:00',end:'10:15'};
  assert.equal(run().additions.length,0);
  delete plan.campusHours;
  const others=[{...year,published:{...emptySchedule(),slots:[{...lesson(),teacher,start:'08:00',end:'08:55'}]}}];
  assert.equal(generate(plan,year,refs,{rules,leave:[],others},config).additions.length,0);
  plan.slots=run().additions;
  assert.match(publicationIssues(plan,year,[],others,rules)[0],/travel/);
});

test('alternate Saturday and a later external lesson count toward the same week',()=>{
  const {refs,teacher,section,subject,settings}=fixture();
  refs.assignments=refs.assignments.slice(0,1);
  const plan=emptySchedule();
  plan.days=[1];
  plan.events.push({kind:'Working',id:randomUUID(),title:'Working Saturday',from:'2026-04-11',to:'2026-04-11'});
  assert.deepEqual(generate(plan,year,refs,{leave:[],others:[]},settings).additions.map(x=>x.day),[1,6]);
  plan.slots=[{...lesson(),teacher,section,subject}];
  const others=[{...year,published:{...emptySchedule(),slots:[{...lesson(),teacher,day:3}]}}];
  assert.match(publicationIssues(plan,year,[],others,new Map([[teacher,{windows:[],weekly:1}]]))[0],/weekly/);
});

test('different bells share a room and teacher by actual time, not period number',()=>{
  const {refs,teacher,settings,section,subject}=fixture();
  refs.assignments=refs.assignments.slice(0,1);
  const plan=emptySchedule();
  plan.days=[1];
  plan.slots=[{...lesson(),start:'08:30',end:'09:10'}];
  const config=generatorSchema.parse({...settings,custom:{[section]:[{start:'09:05',end:'09:35'},{start:'09:35',end:'10:05'}]},
    targets:[{section,subject,count:1}]});
  const out=generate(plan,year,refs,{leave:[],others:[]},config);
  assert.deepEqual(out.additions.map(l=>[l.teacher,l.period,l.start]),[[teacher,2,'09:35']]);
});

function lesson():Lesson {
  return {id:randomUUID(),section:randomUUID(),teacher:randomUUID(),subject:randomUUID(),room:'Lab',
    kind:'Lesson',period:1,day:1,start:'09:00',end:'09:45'};
}

test('timetable permissions are independent and subject to the feature switch',()=>{
  const actor={permissions:['timetable.view'],disabledFeatures:new Set<string>()};
  assert.equal(allowed(actor,false),true);
  assert.equal(allowed(actor,true),false);
  actor.permissions=['timetable.manage'];
  assert.equal(allowed(actor,false),false);
  assert.equal(allowed(actor,true),true);
  actor.disabledFeatures.add('TIMETABLE');
  assert.equal(allowed(actor,true),false);
});

test('overlap checks distinguish sections, teachers and rooms; adjoining periods are valid',()=>{
  const a=lesson(), b={...lesson(),room:'lab',period:2};
  const check=(changes:Partial<Lesson>)=>checkPlan({...emptySchedule(),slots:[a,{...b,...changes}]},year);
  assert.throws(()=>check({section:a.section}),/Section conflict/);
  assert.throws(()=>check({teacher:a.teacher}),/Teacher conflict/);
  assert.throws(()=>check({}),/Room lab conflict/);
  check({section:a.section,teacher:a.teacher,start:'09:45',end:'10:30'});
});

test('dated cover resolves leave but cannot double book another campus',()=>{
  const a=lesson(), b=lesson();
  const plan={...emptySchedule(),slots:[a]};
  const leave=[{teacher:a.teacher,from:date,to:date,start:'08:00',end:'10:00'}];
  assert.match(publicationIssues(plan,year,leave,[])[0],/unavailable/);
  plan.cover.push({date,slot:a.id,teacher:b.teacher});
  assert.deepEqual(publicationIssues(plan,year,leave,[]),[]);
  const other={...year,published:{...emptySchedule(),slots:[b]}};
  assert.match(publicationIssues(plan,year,leave,[other])[0],/already scheduled/);
  const next=effective(plan,'2026-04-13')[0];
  assert.ok(next.kind==='Lesson' && next.teacher===a.teacher && !next.substitute);
  plan.events.push({id:randomUUID(),kind:'Holiday',title:'Closed',from:date,to:date});
  assert.deepEqual(effective(plan,date),[]);
  assert.throws(()=>checkPlan(plan,year),/working date/);
});

test('working exceptions can reopen weekends, but not overlap vacations',()=>{
  const plan=emptySchedule();
  const range={from:year.end,to:year.end};
  assert.equal(working(plan,year.end),false);
  plan.events.push({...range,id:randomUUID(),title:'Open',kind:'Working'});
  assert.equal(working(plan,year.end),true);
  plan.events.push({...range,id:randomUUID(),title:'Closed',kind:'Vacation'});
  assert.throws(()=>checkPlan(plan,year),/overlap/);
});

test('section half-days close shared breaks without changing the campus schedule',()=>{
  const plan=emptySchedule(),section=randomUUID();
  plan.slots.push({kind:'Break',id:randomUUID(),day:1,title:'Lunch',start:'12:15',end:'13:00'});
  plan.events.push({id:randomUUID(),kind:'Working',cutoff:'12:30',title:'Early close',from:date,to:date,sections:[section]});
  assert.equal(effective(plan,date,section).length,0);
  assert.equal(effective(plan,date).length,1);
  plan.events.push({id:randomUUID(),kind:'Holiday',category:'Emergency',title:'Closed',from:date,to:date});
  assert.equal(working(plan,date,section),false);
  assert.equal(effective(plan,date).length,0);
});
