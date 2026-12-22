import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize,nextStage} from '../src/services/accreditation.js';
import {rights} from '../src/services/governance.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';
const indicator={domain:'Quality',owner:null,responsible:null,name:'Score',target:80,weight:1,id:'a'};
const items=[indicator,{...indicator,id:'b',weight:3}];
const review={id:'1',indicator_id:'a',score:0,overdue:true,due:'2026-01-01',attached:true,linked:false,
  notes:'Baseline',improvement:'Review',created_at:'2026-01-01'};
test('Unassessed scores stay distinct from zero, and missing evidence blocks review',()=>{
  assert.equal(summarize(items,[]).stats.score,null);
  const partial=summarize(items,[review]).stats;
  assert.equal(partial.score,0);
  assert.equal(partial.overdue,1);
  assert.throws(()=>nextStage('Draft','Submit',partial));
  const missing=summarize([indicator],[{...review,attached:false}]).stats;
  assert.equal(missing.ready,false);
});
test('Only the latest score counts; open gaps block finalization but allow return',()=>{
  const pass={...review,indicator_id:'b',score:100};
  const gap=summarize(items,[review,pass]).stats;
  assert.equal(gap.score,75);
  assert.equal(nextStage('Draft','Submit',gap),'Review');
  assert.throws(()=>nextStage('Review','Finalize',gap));
  assert.equal(nextStage('Review','Return',gap),'Draft');
  const ready=summarize(items,[{...review,score:80},review,pass]).stats;
  assert.equal(ready.score,95);
  assert.equal(ready.overdue,0);
  assert.equal(nextStage('Review','Finalize',ready),'Final');
  assert.throws(()=>nextStage('Final','Return',ready));
});
test('Governance rights do not implicitly grant accreditation',()=>{
  const actor={roleCode:'PRINCIPAL',permissions:['governance.view'],disabledFeatures:new Set<string>()} as TenantAccessProfile;
  assert.throws(()=>rights(actor,'ACCREDITATION'));
  actor.permissions=['accreditation.view'];
  assert.equal(rights(actor,'ACCREDITATION').manage,false);
  actor.disabledFeatures.add('ACCREDITATION');
  assert.throws(()=>rights(actor,'ACCREDITATION'));
});
