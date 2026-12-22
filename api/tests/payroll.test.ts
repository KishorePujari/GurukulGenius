import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate,terms,rights} from '../src/services/payroll-rules.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';
const row={id:'s',name:'test',code:'test',terms:{basic:2900000,allowances:0,pf:10000,tax:0,other:5000},
  absent:1,half:1,leave:3,days:29,denominator:29,missing:0,pending:0,revision:null};
test('Payroll prorates in paise for leap year and partial employment',()=>{
  assert.equal(calculate(row).net,2735000);
  assert.equal(calculate({...row,days:15}).net,1335000);
  assert.equal(calculate({...row,days:15}).paidDays,13.5);
  assert.ok(!terms.safeParse({...row.terms,basic:0.5}).success);
});
test('Unresolved pay, attendance, leave or excessive deductions block processing',()=>{
  for(const override of [{terms:null},{missing:1},{pending:1},{terms:{...row.terms,tax:3000000}}])
    assert.ok(calculate({...row,...override}).issue);
});
test('Payroll grants do not imply attendance, self service or publication',()=>{
  const a={roleCode:'HR_ADMIN',permissions:['payroll.process'],disabledFeatures:new Set<string>()} as TenantAccessProfile;
  assert.equal(rights(a,'run').publish,false);
  for(const mode of ['attendance','salary','self'] as const) assert.throws(()=>rights(a,mode));
  assert.throws(()=>rights({...a,roleCode:'PARENT'},'run'));
  assert.throws(()=>rights({...a,disabledFeatures:new Set(['PAYROLL_MANAGEMENT'])},'run'));
});
