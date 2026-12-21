import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { permitted,selection } from '../src/services/invitations.js';
import { inviteAdmittedParent } from '../src/services/invitations.js';
import { familyWards } from '../src/repositories/timetable.js';
import type {Client} from '../src/repositories/people-import.js';
import {env} from '../src/config.js';

test('admission only issues a new verified parent invitation within scope',async t=>{
  const s={institutionId:randomUUID(),campusId:randomUUID()};
  const student=randomUUID();
  const actor={permissions:['invitations.manage'],roleCodes:[],allowedCampusIds:[s.campusId],
    disabledFeatures:new Set<string>()} as unknown as TenantAccessProfile;
  let status='Pending';
  const writes:unknown[][]=[];
  const client={query:async(sql:string,args:unknown[])=>{
    assert.equal(args[0],s.institutionId);
    if (sql.includes('FROM product_capabilities')) return {rowCount:2};
    if (sql.includes('FROM candidates')) {
      assert.deepEqual(args,[s.institutionId,s.campusId,false,student]);
      return {rows:[{status,role_code:'PARENT',source_id:'source',mobile:'******1234'}]};
    }
    if (sql.includes('INSERT INTO user_invitations')) {
      writes.push(args);
      return {rowCount:1,rows:[{id:randomUUID()}]};
    }
    assert.match(sql,/INSERT INTO audit_logs/);
    return {};
  }} as unknown as Client;
  for (const a of [{...actor,permissions:['invitations.view']},{...actor,allowedCampusIds:[]}]) {
    assert.equal((await inviteAdmittedParent(client,s,a,student,'MANUAL')).status,'Unavailable');
  }
  for (status of ['Pending','Activated','Linked','Expired','Revoked']) {
    assert.equal((await inviteAdmittedParent(client,s,actor,student,'MANUAL')).status,status);
  }
  assert.equal(writes.length,0);
  status='Not invited';
  const manual=await inviteAdmittedParent(client,s,actor,student,'MANUAL');
  assert.match(manual.link!.token,/^[0-9a-f]{64}$/);
  assert.notEqual(writes[0][4],manual.link!.token);
  assert.equal(writes[0][7],null);
  const secret=env.STUDENT_PII_SECRET;
  const original=process.env;
  t.after(()=>{env.STUDENT_PII_SECRET=secret;process.env=original;});
  env.STUDENT_PII_SECRET='x'.repeat(32);
  process.env={...original,INVITE_CHANNELS:'SMS',INVITE_PROVIDER_URL:'https://example.invalid',
    INVITE_PROVIDER_TOKEN:'mock',INVITE_WEB_ROOT:'https://example.invalid'};
  const sms=await inviteAdmittedParent(client,s,actor,student,'SMS');
  assert.equal(sms.status,'Queued');
  assert.equal(sms.link,undefined);
  assert.equal(JSON.parse(String(writes[1][7])).id,'source');
});

test('family lookup only queries the active school with the signed-in role and campus',async()=>{
  const a={tenantId:randomUUID(),accountId:randomUUID(),roleCode:'PARENT',campusId:randomUUID()} as TenantAccessProfile;
  let queries=0;
  const client={query:async(_:string,args:unknown[])=>{
    queries++;
    assert.deepEqual(args,[a.tenantId,a.accountId,a.roleCode,a.campusId]);
    return {rows:[{studentId:'first'},{studentId:'second'}]};
  }} as unknown as Client;
  assert.deepEqual(await familyWards(randomUUID(),a,client),[]);
  assert.deepEqual(await familyWards(a.tenantId,{...a,roleCode:'TEACHER'},client),[]);
  assert.equal((await familyWards(a.tenantId,a,client)).length,2);
  assert.equal(queries,1);
});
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
