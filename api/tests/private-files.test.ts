import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {parseFile,permitted} from '../src/services/private-files.js';
import {noticeVisibility} from '../src/repositories/private-files.js';
import {env,assertProductionConfig} from '../src/config.js';

const school=randomUUID(), id=randomUUID();
const actor={accountId:randomUUID(),profileId:randomUUID(),tenantId:school,campusId:null,
  allowedCampusIds:[randomUUID()],roleCode:'PARENT',roleCodes:['PARENT'],permissions:['attendance.view'],
  isCompanyRole:false,isInstitutionAdminRole:false,disabledFeatures:new Set<string>()};

test('private paths bind files to records and reject invalid names, formats and foreign prefixes',()=>{
  const url='/uploads/attendance-leave-docs/'+school+'-'+id+'-123.pdf';
  assert.equal(parseFile(school,url)?.id,id);
  assert.equal(parseFile(randomUUID(),url),null);
  for(const path of [url+'.html',url+'?x',url.replace('pdf','svg'),url.replace('uploads','uploads/..'),
    '/uploads/constructor/'+id+'.jpg','/uploads/staff-photos/name.png','/uploads/institution-logos/'+id+'.png'])
    assert.equal(parseFile(school,path),null);
});

test('family reads require the linked student, permission and correct file category',async()=>{
  const photo=parseFile(school,'/uploads/student-photos/'+id+'.png')!;
  const row={student_id:id};
  assert.equal(await permitted(actor,school,photo,row,[id]),true);
  assert.equal(await permitted(actor,school,photo,row,[randomUUID()]),false);
  assert.equal(await permitted({...actor,permissions:[]},school,photo,row,[id]),false);
  const document=parseFile(school,'/uploads/staff-documents/'+id+'-123.pdf')!;
  assert.equal(await permitted(actor,school,document,{account_id:actor.accountId},[id]),false);
  const staff={...actor,roleCode:'TEACHER',permissions:['hr.view']};
  assert.equal(await permitted(staff,school,document,{staff_id:id},[],id),true);
  assert.equal(await permitted(staff,school,document,{staff_id:randomUUID()},[],id),false);
});

test('notice visibility binds roles, campus and profile and excludes drafts and expired posts',()=>{
  const values:unknown[]=[school];
  const clause=noticeVisibility(actor,values);
  assert.deepEqual(values,[school,actor.allowedCampusIds,actor.roleCodes,actor.profileId]);
  assert.match(clause,/PUBLISHED/);
  assert.match(clause,/due_at>now/);
  assert.match(noticeVisibility({...actor,permissions:['noticeboard.manage']},[]),/campus_id/);
});

test('production refuses insecure defaults',()=>{
  const safe={...env,NODE_ENV:'production',AUTH_DEBUG_HINTS:false,DEMO_MODE_ENABLED:false,CORS_ORIGIN:'https://school.example',
    JWT_ACCESS_SECRET:randomUUID(),JWT_REFRESH_SECRET:randomUUID(),STUDENT_PII_SECRET:randomUUID()};
  assert.doesNotThrow(()=>assertProductionConfig(safe));
  for(const override of [{DEMO_MODE_ENABLED:true},{CORS_ORIGIN:'*'},{JWT_ACCESS_SECRET:'replace-me'},
    {JWT_REFRESH_SECRET:safe.JWT_ACCESS_SECRET},{AUTH_DEBUG_HINTS:true}])
    assert.throws(()=>assertProductionConfig({...safe,...override}),/Unsafe production/);
});
