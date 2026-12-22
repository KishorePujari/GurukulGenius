import test from 'node:test';
import assert from 'node:assert/strict';
import {annual,dates,evidence,statements} from '../src/services/accounting.js';
test('year boundary and prior earnings carry forward',()=>{
  assert.equal(dates('2026-03').start,'2025-04-01');
  assert.equal(dates('2026-04').end,'2027-03-31');
  const r=statements([
    {debit:'Bank',credit:'Fee income',opening:'500',movement:'1200'},
    {debit:'Expense: Payroll',credit:'Salary payable',opening:'100',movement:'700'},
    {debit:'Expense: Payroll',credit:'Deductions payable',opening:'0',movement:'100'}
  ]);
  assert.equal(r.assets,'1700');
  assert.equal(r.liabilities,'900');
  assert.equal(r.result,'400');
  assert.equal(r.equity,'400');
});
test('document header must match declared content',()=>{
  const content=Buffer.from('%PDF-1.6 sample file').toString('base64');
  assert.throws(()=>evidence({mime:'image/png',content}));
  assert.equal(evidence({mime:'application/pdf',content}).bytes.length,20);
});
test('annual operations reject unauthorized users before querying',async()=>{
  const s={month:'2025-04',institutionId:'school',campusId:null};
  const a={permissions:['fees.books.view']} as Parameters<typeof annual>[2];
  for(const action of ['backfill','close','reopen','export'])
    await assert.rejects(annual({} as never,s,a,action,{}),/permission/);
});
