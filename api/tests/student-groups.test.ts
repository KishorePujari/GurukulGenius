import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {rights,contest} from '../src/services/student-groups.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

test('Student group management requires view and never applies to families',()=>{
  const access=(roleCode:string,permissions=['lms.groups.view','lms.groups.manage'])=>
    rights({roleCode,permissions} as TenantAccessProfile);
  assert.equal(access('PARENT')?.manage,false);
  assert.equal(access('STUDENT')?.manage,false);
  assert.equal(access('TEACHER',['lms.groups.view'])?.manage,false);
  assert.equal(access('PRINCIPAL',['lms.groups.manage']),null);
  assert.equal(access('PRINCIPAL')?.manage,true);
});
test('Inter-house contests require at least two distinct houses and a valid day',()=>{
  const p={title:'Quiz',day:'2026-12-01',houses:[randomUUID(),randomUUID()]};
  assert.ok(contest.safeParse(p).success);
  const [id]=p.houses;
  for(const houses of [[],[id],[id,id.toUpperCase()]])assert.equal(contest.safeParse({...p,houses}).success,false);
  assert.equal(contest.safeParse({...p,day:'2026-02-31'}).success,false);
});
