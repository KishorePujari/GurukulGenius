import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { checkPlan, effective, emptySchedule, publicationIssues, working, type Lesson } from '../src/services/schedule-rules.js';
import { allowed } from '../src/services/timetable.js';

const date='2026-04-06';
const year={start:date,end:'2026-04-12'};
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
