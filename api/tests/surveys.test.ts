import test from 'node:test';
import assert from 'node:assert/strict';
import {form,rights,sentiment,report} from '../src/services/surveys.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

test('Only eligible leadership can manage, even with stray permission grants',()=>{
  const actor={roleCode:'PARENT',permissions:['surveys.view','surveys.manage'],disabledFeatures:new Set<string>()} as TenantAccessProfile;
  assert.equal(rights(actor).manage,false);
  assert.equal(rights({...actor,roleCode:'PRINCIPAL'}).manage,true);
  assert.throws(()=>rights({...actor,roleCode:'TEACHER'}));
  assert.throws(()=>rights({...actor,disabledFeatures:new Set(['SURVEYS'])}));
});
test('Survey category constrains audience and teacher',()=>{
  const v={title:'Check in',deadline:'2028-01-01',category:'Student feedback',audience:'STUDENT',questions:['I feel safe']};
  assert.ok(form.safeParse(v).success);
  assert.equal(form.safeParse({...v,category:'Teacher evaluation'}).success,false);
  assert.equal(form.safeParse({...v,audience:'PARENT'}).success,false);
  assert.equal(form.safeParse({...v,questions:['Good','good']}).success,false);
});
test('Sentiment handles mixed, unrecognized, empty and negated comments separately',()=>{
  assert.equal(sentiment('Helpful but slow'),'mixed');
  assert.equal(sentiment('Not helpful'),'negative');
  assert.equal(sentiment('Clear and kind'),'positive');
  assert.equal(sentiment('School bus'),'unclassified');
  assert.equal(sentiment(' '),'');
});
test('Reports suppress small groups, including the separate comment sample',()=>{
  const questions=['I feel safe','Lessons are clear'];
  const t={responses:5,sums:['24','15'],favorable:[5,2],positive:2,negative:1,mixed:1,unclassified:0};
  assert.deepEqual(report(questions,{...t,responses:4}),{suppressed:true});
  const result=report(questions,t);
  assert.equal(result.sentiment,null);
  assert.equal(result.average,3.9);
  assert.equal(result.results?.[1].favorable,40);
  assert.equal(result.recommendations?.[0].question,questions[1]);
  assert.equal(report(questions,{...t,unclassified:1}).sentiment?.unclassified,1);
});
