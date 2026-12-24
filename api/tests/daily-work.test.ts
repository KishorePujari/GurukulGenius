import test from 'node:test';
import assert from 'node:assert/strict';
import {resolvePreference} from '../src/services/notifications-service.js';
import {periodsFor} from '../src/services/daily-work.js';
import {emptySchedule} from '../src/services/schedule-rules.js';

test('work changes with published cover and holiday, not the original teacher',()=>{
  const plan=emptySchedule();
  const d={campus:'site',teacher:'first',year:'year',day:'2026-02-02',time:'09:30',lessons:[],plan};
  plan.slots.push({id:'one',kind:'Lesson',day:1,section:'sec',subject:'sub',period:1,room:'A',
    teacher:'first',start:'09:00',end:'10:00'});
  assert.equal(periodsFor(d)[0].phase,'Now');
  assert.equal(periodsFor(d)[0].end,'10:00');
  assert.equal(periodsFor(d)[0].room,'A');
  plan.cover.push({date:d.day,slot:'one',teacher:'second'});
  assert.deepEqual(periodsFor(d),[]);
  d.teacher='second';
  assert.equal(periodsFor(d)[0].substitute,true);
  plan.events.push({id:'x',title:'Closed',kind:'Holiday',from:d.day,to:d.day});
  assert.deepEqual(periodsFor(d),[]);
});

test('role, permission and policy gates precede personal preferences',()=>{
  const row={notification_code:'FEE_REMINDER',notification_name:'Fees',description:null,feature_code:'FEES',
    default_enabled:true,default_user_editable:true,sort_order:1,audience_roles:['PARENT'],audience_permissions:['fees.view']};
  const ctx={institutionId:'school',roleCode:'DRIVER',permissions:['fees.view']};
  const muted=new Map([[row.notification_code,false]]);
  assert.equal(resolvePreference(row,ctx,[],[],[],new Map()).featureEnabled,false);
  ctx.roleCode='PARENT';
  assert.equal(resolvePreference(row,{...ctx,permissions:[]},[],[],[],new Map()).featureEnabled,false);
  assert.equal(resolvePreference(row,ctx,[],[],[],muted).enabled,false);
  const duty={...row,employee_required:true,audience_roles:['TEACHER']};
  ctx.roleCode='TEACHER';
  const required=resolvePreference(duty,ctx,[],[],[],muted);
  assert.ok(required.enabled&&!required.isEditable);
  assert.equal(resolvePreference(duty,{...ctx,disabledFeatures:new Set(['FEES'])},[],[],[],muted).enabled,false);
  assert.equal(resolvePreference(duty,ctx,[],[{notification_code:row.notification_code,role_code:'*',
    policy_mode:'MANDATORY_OFF',default_enabled_override:null}],[],muted).enabled,false);
});
