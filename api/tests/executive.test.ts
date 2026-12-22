import test from 'node:test';
import assert from 'node:assert/strict';
import {rights,summarize,project} from '../src/services/executive.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

test('Forecast uses completed months only and never fills missing source access',()=>{
  const year={id:'y',name:'Y',start:'2026-01-01',end:'2026-12-31'};
  const trend=[3,9,6,100].map((admissions,i)=>({month:'2026-0'+(i+1),admissions}));
  assert.deepEqual(project(trend,year,'2026-04-10'),{month:'2026-05',from:'2026-01',to:'2026-03',admissions:6,net:null});
  assert.equal(project(trend,year,'2026-03-10'),null);
  assert.equal(project(trend,year,'2026-06-10'),null);
  assert.equal(project(trend,{...year,start:'2026-01-02'},'2026-04-10'),null);
  assert.equal(project(trend,{...year,end:'2026-05-20'},'2026-04-10'),null);
});

test('Dashboard access does not imply access to underlying reports',()=>{
  const actor=(roleCode:string,disabled:string[]=[])=>({roleCode,disabledFeatures:new Set(disabled),
    permissions:['dashboard.executive.view','fees.books.view']} as TenantAccessProfile);
  assert.throws(()=>rights(actor('PARENT')));
  assert.throws(()=>rights(actor('PRINCIPAL',['EXECUTIVE_DASHBOARD'])));
  assert.throws(()=>rights({...actor('COMPANY_CEO'),permissions:[]}));
  assert.deepEqual(rights(actor('PRINCIPAL')),{students:false,exams:false,books:false,fees:false});
  assert.equal(rights(actor('SUPER_ADMIN',['FEES_MANAGEMENT'])).books,false);
});

test('Published outcomes are weighted by result count, with central expenses only in complete reports',()=>{
  const ids=['a','b'];
  const scope={institution:'one',year:{id:'year',name:'year',start:'',end:''},students:['a'],fees:[],books:ids,exams:ids,shared:true};
  const data={students:[],fees:[],exams:[{id:'a',passed:1,assessed:1,marks:90},{id:'b',passed:0,assessed:3,marks:60}],
    books:[{id:'a',month:'2026-01',income:'1000',expense:'200'},{id:null,month:'2026-01',income:'0',expense:'150'}]};
  const all=summarize(data,ids,scope,true);
  assert.equal(all.exams?.passRate,25);
  assert.equal(all.exams?.average,37.5);
  assert.equal(all.enrollment,null);
  assert.equal(all.books?.net,'650');
  assert.equal(summarize(data,['a'],scope).books?.net,'800');
  assert.equal(summarize(data,['b'],scope).exams?.passRate,0);
  assert.equal(summarize({...data,exams:[]},ids,scope).exams?.passRate,null);
});
