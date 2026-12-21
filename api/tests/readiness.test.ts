import assert from 'node:assert/strict';
import test from 'node:test';
import { changeSchema, evaluate } from '../src/services/readiness.js';

const prepared = {
  active:true,campus:true,year:true,classes:true,subjects:true,admin:true,activated:true,
  job:'new',reviewed:true,routed:true,server:'LOCAL',state:'ONBOARDING'
};

test('required checks gate launch independently of optional progress',()=>{
  const result = evaluate(prepared,true);
  assert.equal(result.state,'READY');
  assert.equal(result.score,73);
  assert.deepEqual(result.actions,['LAUNCH']);
  for (const key of ['active','campus','year','classes','subjects','admin','activated','reviewed','routed']) {
    const pending = evaluate({...prepared,[key]:false},true);
    assert.equal(pending.state,'ONBOARDING');
    assert.equal(pending.actions.includes('LAUNCH'),false);
  }
  assert.equal(evaluate({...prepared,server:'UNKNOWN'},true).ready,false);
});

test('read-only operators and company-linked schools have no lifecycle actions',()=>{
  for (const state of ['DRAFT','ONBOARDING','LIVE','SUSPENDED','ARCHIVED']) {
    assert.deepEqual(evaluate({...prepared,state},false).actions,[]);
    assert.deepEqual(evaluate({...prepared,state,corporate:true},true).actions,[]);
  }
});

test('checklist regressions cannot silently suspend a live school or reopen an archive',()=>{
  assert.deepEqual(evaluate({state:'DRAFT'},true).actions,['START']);
  assert.deepEqual(evaluate({state:'LIVE'},true).actions,['SUSPEND']);
  assert.deepEqual(evaluate({state:'SUSPENDED'},true).actions,['RESUME','ARCHIVE']);
  assert.deepEqual(evaluate({...prepared,state:'ARCHIVED'},true).actions,[]);
  assert.equal(changeSchema.safeParse({action:'LAUNCH',version:0}).success,true);
  for (const invalid of [{action:'LAUNCH'},{action:'LIVE',version:1},{action:'LAUNCH',version:0,ready:true}]) {
    assert.equal(changeSchema.safeParse(invalid).success,false);
  }
});
