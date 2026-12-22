import test from 'node:test';
import assert from 'node:assert/strict';
import {rights,checkPayment,checkReview} from '../src/services/books.js';

test('books: view does not grant write or approve, feature and scope are mandatory',()=>{
  const a={permissions:['fees.books.view'],roleCode:'SUPER_ADMIN',disabledFeatures:new Set<string>()} as Parameters<typeof rights>[0];
  assert.deepEqual(rights(a),{manage:false,approve:false});
  assert.throws(()=>rights({...a,roleCode:'CAMPUS_ADMIN'}));
  assert.throws(()=>rights({...a,permissions:['fees.books.manage']}));
  assert.throws(()=>rights({...a,disabledFeatures:new Set(['FEES_MANAGEMENT'])}));
});
test('review must be independent and final',()=>{
  const b={maker:'author',state:'Pending'};
  assert.throws(()=>checkReview(b,'author'));
  checkReview(b,'reviewer');
  assert.throws(()=>checkReview({...b,state:'Rejected'},'reviewer'));
});
test('payments enforce approval, chronology and the remaining amount',()=>{
  const b={amount:'901',paid:'801',day:'2026-03-01',state:'Approved'};
  checkPayment(b,100,b.day);
  assert.throws(()=>checkPayment(b,101,b.day));
  assert.throws(()=>checkPayment(b,1,'2026-02-28'));
  assert.throws(()=>checkPayment({...b,state:'Pending'},1,b.day));
});
