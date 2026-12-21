import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { permitted,selection } from '../src/services/invitations.js';
import { canLicense,licenseSchema } from '../src/services/licenses.js';
import type { TenantAccessProfile } from '../src/services/tenant-access-service.js';

test('viewing invitations cannot grant access; either disabled feature blocks management',()=>{
  const actor={permissions:['invitations.view'],disabledFeatures:new Set<string>()};
  assert.equal(permitted(actor,false),true);
  assert.equal(permitted(actor,true),false);
  actor.permissions=['invitations.manage'];
  assert.equal(permitted(actor,true),true);
  for (const f of ['USER_INVITATIONS','USERS_MANAGEMENT']) {
    actor.disabledFeatures=new Set([f]);
    assert.equal(permitted(actor,false),false);
    assert.equal(permitted(actor,true),false);
  }
});

test('invitation batches cannot choose a role or destination',()=>{
  const item={id:randomUUID(),version:null};
  assert.ok(selection.safeParse([item]).success);
  for (const input of [[],Array(26).fill(item),[{...item,role:'SUPER_ADMIN'}],[{...item,mobile:'9000000000'}]]) {
    assert.equal(selection.safeParse(input).success,false);
  }
});

test('licenses require company scope, permission and feature',()=>{
  const actor={isCompanyRole:true,permissions:['licenses.manage'],disabledFeatures:new Set<string>()} as TenantAccessProfile;
  assert.ok(canLicense(actor));
  assert.ok(!canLicense({...actor,isCompanyRole:false}));
  assert.ok(!canLicense({...actor,permissions:[]}));
  assert.ok(!canLicense({...actor,disabledFeatures:new Set(['LICENSE_MANAGEMENT'])}));
});

test('license changes require positive limits, expiry and version',()=>{
  const data={institutionId:randomUUID(),plan:'Standard',trial:false,studentLimit:500,campusLimit:1,expiry:'2099-12-31',version:1};
  assert.ok(licenseSchema.safeParse(data).success);
  for (const invalid of [{studentLimit:0},{campusLimit:-1},{expiry:'2099-02-30'},{version:undefined},{price:500}]) {
    assert.ok(!licenseSchema.safeParse({...data,...invalid}).success);
  }
});
