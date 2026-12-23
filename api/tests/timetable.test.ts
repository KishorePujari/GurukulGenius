import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { checkPlan, effective, emptySchedule, publicationIssues, working, type Lesson } from '../src/services/schedule-rules.js';
import { allowed } from '../src/services/timetable.js';
import {generate,generatorSchema} from '../src/services/timetable-generator.js';

const date='2026-04-06';
const year={start:date,end:'2026-04-12'};
function fixture(){
  const {section,subject,teacher}=lesson(),course=randomUUID();
  const teachers=[teacher,randomUUID()].map(id=>({id,name:id}));
  const refs={sections:[{id:section,name:'A',course}],subjects:[{id:subject,name:'Math',course}],teachers,
    assignments:teachers.map(t=>({teacher:t.id,section,subject}))};
  const settings={rooms:['Lab'],periods:[{start:'09:00',end:'09:45'}],daily:1,weekly:2,targets:[{section,subject,count:5}]};
  return {refs,settings,section,subject,teacher};
}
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
