import test from 'node:test';
import assert from 'node:assert/strict';
import {valuation,plusMonths,observation,rights} from '../src/services/assets.js';

test('straight line rounds cumulative paise and never falls below residual',()=>{
  const r={started:'2024-01-31',cost:'10001',salvage:'1000',life:3};
  assert.equal(valuation(r,'2024-02-28').months,0);
  assert.equal(valuation(r,'2024-02-29').depreciation,'3000');
  assert.equal(valuation(r,'2024-03-31').depreciation,'6001');
  assert.equal(valuation(r,'2030-01-01').value,'1000');
  assert.equal(plusMonths('2024-02-29',12),'2025-02-28');
});
test('exception evidence and quantity are consistent',()=>{
  const p={id:'12345678-1234-4234-8234-123456789abc',kind:'Asset',code:'ABC',condition:'Missing',actual:0};
  assert.throws(()=>observation.parse(p));
  assert.throws(()=>observation.parse({...p,note:'Not found',actual:1}));
  observation.parse({...p,note:'Not found'});
  assert.throws(()=>observation.parse({...p,kind:'Stock',condition:'Counted',actual:-1}));
});
test('assets permissions are separate from stock and block family and vendors',()=>{
  const a={roleCode:'SUPER_ADMIN',permissions:['assets.view','assets.verify'],disabledFeatures:new Set<string>()} as Parameters<typeof rights>[0];
  assert.deepEqual(rights(a),{manage:false,verify:true,inventory:false,convert:false});
  for(const roleCode of ['VENDOR','PARENT','STUDENT'])assert.throws(()=>rights({...a,roleCode}));
  assert.throws(()=>rights({...a,disabledFeatures:new Set(['FIXED_ASSETS'])}));
});
