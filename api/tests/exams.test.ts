import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {emptySchedule} from '../src/services/schedule-rules.js';
import {definition, result,validateCalendar,validateMarks,type Cycle} from '../src/services/exam-rules.js';
import {authorize} from '../src/services/exams.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

const id=randomUUID();
const date='2026-04-06';
const paper={subject:randomUUID(),teacher:randomUUID(),component:'Theory',date,start:'09:00',end:'11:00',
  room:'Hall',max:100,pass:35,weight:3};
const input=definition.parse({section:randomUUID(),name:'Unit 1',type:'Test',term:'One',
  papers:[paper],scale:[{min:0,grade:'C'},{min:80,grade:'A'}]});
function cycle():Cycle {
  return {...input,id:randomUUID(),version:1,state:'Scheduled',sectionName:'I',students:[{name:'Example',id}],
    papers:[{...paper,subjectName:'Math',teacherName:'Example',marks:{[id]:90},status:'Approved'}],results:{}};
}

test('weighted results, grading boundary, absent and exempt outcomes',()=>{
  const e=cycle();
  e.papers.push({...e.papers[0],component:'Project',weight:1,marks:{[id]:50}});
  assert.equal(result(e,id).percentage,80);
  assert.equal(result(e,id).grade,'A');
  e.papers[1].marks[id]='Absent';
  assert.equal(result(e,id).status,'Fail');
  e.papers[1].marks[id]='Exempt';
  assert.equal(result(e,id).percentage,90);
  e.papers[0].marks[id]='Exempt';
  assert.equal(result(e,id).percentage,null);
});
test('incomplete drafts are allowed but missing, out-of-range or unrelated marks cannot be submitted',()=>{
  const e=cycle(),p=e.papers[0];
  validateMarks(e,p,{},false);
  for(const values of [{},{[id]:101},{[id]:-1},{[randomUUID()]:5}])
    assert.throws(()=>validateMarks(e,p,values,true));
});
test('subject grades group components by subject id and isolate exempt papers',()=>{
  const e=cycle(),p=e.papers[0];
  e.papers.push({...p,component:'Practical',weight:1,marks:{[id]:50}},
    {...p,subject:randomUUID(),subjectName:'Art',marks:{[id]:'Exempt'}});
  assert.deepEqual(result(e,id).breakdown,[
    {name:'Math',percentage:80,grade:'A',status:'Pass'},
    {name:'Art',percentage:null,grade:'-',status:'Exempt'}
  ]);
  p.marks[id]='Absent';
  assert.equal(result(e,id).breakdown[0].status,'Fail');
});
test('exam calendar rejects closures, teacher leave, concurrent room bookings and other classes',()=>{
  const year={start:date,end:date},calendar=emptySchedule();
  validateCalendar(input,year,calendar,[],[]);
  assert.throws(()=>validateCalendar(input,year,calendar,[{...paper,teacher:randomUUID(),section:randomUUID()}],[]),/conflict/);
  assert.throws(()=>validateCalendar(input,year,calendar,[],[{...paper,from:date,to:date}]),/unavailable/);
  calendar.slots.push({...paper,kind:'Lesson',id:randomUUID(),section:randomUUID(),day:1,period:1});
  assert.throws(()=>validateCalendar(input,year,calendar,[],[]),/Timetable/);
  calendar.events.push({id:randomUUID(),kind:'Vacation',title:'Closed',from:date,to:date});
  assert.throws(()=>validateCalendar(input,year,calendar,[],[]),/Non-working/);
});
test('feature, action and export grants are independent',()=>{
  const a={permissions:['exams.view','exams.marks.entry'],disabledFeatures:new Set<string>(),roleCode:'TEACHER'} as TenantAccessProfile;
  authorize(a,'entry','submit');
  assert.throws(()=>authorize(a,'entry','approve'));
  assert.throws(()=>authorize(a,'entry','publish'));
  assert.throws(()=>authorize(a,'view','export'));
  a.permissions=['exams.manage'];
  assert.throws(()=>authorize(a,'manage','submit'));
  assert.throws(()=>authorize({...a,roleCode:'PARENT'},'manage','detail'));
  a.disabledFeatures.add('EXAMS_MANAGEMENT');
  assert.throws(()=>authorize(a,'manage','list'));
});
