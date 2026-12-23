import test from 'node:test';
import assert from 'node:assert/strict';
import {allowed,fine} from '../src/services/library.js';
import {milestone} from '../src/services/library-reminders.js';
import {resourceSchema} from '../src/services/library-reading.js';
import {randomUUID} from 'node:crypto';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

function actor(roleCode:string,permissions:string[]):TenantAccessProfile {
  return {roleCode,permissions,disabledFeatures:new Set(),accountId:'a',profileId:'p',tenantId:'t',campusId:'c',
    allowedCampusIds:['c'],roleCodes:[roleCode],isCompanyRole:false,isInstitutionAdminRole:false};
}
test('library roles do not inherit circulation from read access',()=>{
  const reader=actor('STUDENT',['library.view']);
  allowed(reader,false,'reserve');
  allowed(reader,false,'renew');
  assert.throws(()=>allowed(reader,false,'scan'));
  assert.throws(()=>allowed(reader,false,'stockReview'));
  assert.throws(()=>allowed(reader,false,'return'));
  assert.throws(()=>allowed(reader,true,'issue'));
  const parent=actor('PARENT',['library.view','library.manage']);
  allowed(parent,false,'list');
  assert.throws(()=>allowed(parent,true,'borrowers'));
  assert.throws(()=>allowed(parent,false,'cancel'));
  assert.throws(()=>allowed(parent,false,'renew'));
  const operator=actor('LIBRARIAN',['library.manage']);
  allowed(operator,true,'issue');
  operator.disabledFeatures.add('LIBRARY_MANAGEMENT');
  assert.throws(()=>allowed(operator,true,'issue'));
});
test('library reminder cadence skips missed milestones and avoids daily overdue spam',()=>{
  assert.equal(milestone(-1).next,0);
  assert.equal(milestone(0).next,1);
  assert.equal(milestone(1).next,7);
  assert.equal(milestone(16).next,21);
});
test('daily fines start after grace, never before the due date',()=>{
  const rule={days:14,grace:2,rate:125,renewals:1,limit:3};
  assert.equal(fine(rule,-1),0);
  assert.equal(fine(rule,2),0);
  assert.equal(fine(rule,4),250);
});
test('digital editions require one permitted source and a consistent audience',()=>{
  const edition={book:randomUUID(),url:'https://example.org/read',audience:'Campus'};
  assert.ok(resourceSchema.safeParse(edition).success);
  for (const url of ['http://example.org','javascript:alert(1)','https://user:pass@example.org']) {
    assert.equal(resourceSchema.safeParse({...edition,url}).success,false);
  }
  assert.equal(resourceSchema.safeParse({...edition,audience:'Section'}).success,false);
  assert.equal(resourceSchema.safeParse({...edition,section:randomUUID()}).success,false);
  const pdf=Buffer.from('%PDF-1.4\n%%EOF').toString('base64');
  assert.equal(resourceSchema.safeParse({...edition,pdf}).success,false);
  assert.equal(resourceSchema.safeParse({...edition,url:undefined,pdf:'YWJj'}).success,false);
  assert.ok(resourceSchema.safeParse({...edition,url:undefined,pdf}).success);
});
test('parents cannot edit progress, students cannot publish and neither can export',()=>{
  const parent=actor('PARENT',['library.view']);
  const student=actor('STUDENT',['library.view']);
  allowed(parent,false,'open');
  allowed(student,false,'progress');
  assert.throws(()=>allowed(parent,false,'progress'));
  for (const reader of [student,parent]) {
    for (const action of ['resource','hide','recommend','report'] as const) {
      assert.throws(()=>allowed(reader,false,action));
    }
  }
});
