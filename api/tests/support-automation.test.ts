import test from 'node:test';
import assert from 'node:assert/strict';
import {allocate} from '../src/services/student-support.js';
import {milestone} from '../src/services/support-reminders.js';

test('balancing fills lighter caseloads and favours fewer overdue cases on ties',()=>{
  const staff=[{id:'A',name:'A',total:2,overdue:1},{id:'B',name:'B',total:0,overdue:0}];
  const cases=Array.from({length:4},(_,i)=>({id:String(i),version:1,name:'Student',section:'a',subject:'b'}));
  assert.deepEqual(allocate(staff,cases).map(x=>x.owner),['B','B','B','A']);
  assert.equal(staff[1].total,0);
  assert.throws(()=>allocate([],cases),/eligible/);
});

test('only the current milestone fires after downtime or manual escalation',()=>{
  const job={id:'plan',institutionId:'i',campusId:'c',yearId:'y',owner:'staff',today:'2026-12-31',
    due:'2027-01-02',last:null,escalated:false,notified:false};
  assert.equal(milestone(job).next,'2027-01-01');
  assert.equal(milestone({...job,today:'2027-01-01'}).stage,'tomorrow');
  assert.equal(milestone({...job,today:job.due}).next,'2027-01-03');
  const late={...job,today:'2027-01-04'};
  assert.deepEqual(milestone(late),{stage:'overdue',next:null,escalate:true,remind:true,management:true});
  assert.equal(milestone({...late,last:'overdue'}).escalate,false);
  const manual={...job,escalated:true,due:null};
  assert.equal(milestone(manual).management,true);
  assert.equal(milestone({...manual,notified:true}).management,false);
});
