import test from 'node:test';
import assert from 'node:assert/strict';
import { canCreateInitialSetup, initialSetupSchema } from '../src/services/institution-setup.js';

test('initial setup needs both management grants and a company profile', () => {
  const permissions = ['institution.manage', 'campus.manage'];
  assert.equal(canCreateInitialSetup({isCompanyRole: true, permissions}), true);
  assert.equal(canCreateInitialSetup({isCompanyRole: false, permissions}), false);
  for (const permission of [...permissions, 'access_control.manage']) {
    assert.equal(canCreateInitialSetup({isCompanyRole: true, permissions: [permission]}), false);
  }
});

test('initial setup validates the year and cannot specify an existing school', () => {
  const setup = {
    campusName: 'Main Campus', campusCode: ' main ', yearCode: '2026-27',
    startDate: '2026-04-01', endDate: '2027-03-31'
  };
  assert.equal(initialSetupSchema.parse(setup).campusCode, 'MAIN');
  for (const invalid of [
    {institutionId: 'other'}, {campusName: ' '}, {campusCode: 'x/y'}, {yearCode: ''},
    {startDate: '2026-02-30'}, {endDate: setup.startDate}, {endDate: '2025-12-31'}
  ]) {
    assert.equal(initialSetupSchema.safeParse({...setup, ...invalid}).success, false);
  }
});
