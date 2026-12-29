import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {workflowBatch,revision} from '../src/services/offline-workflows.js';
import {workflowTransaction,Confirmed} from '../src/repositories/offline-workflows.js';
import {SetupConflict} from '../src/repositories/onboarding.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';
import {db} from '../src/db.js';
import {rights} from '../src/services/facilities.js';
import {mediaSignature} from '../src/services/offline-media.js';

test('offline files require supported headers and bounded size',()=>{
  for(const [mime,header] of [['application/pdf','%PDF-1.4\n%%EOF'],['audio/mpeg','ID3abcdefghij'],
    ['video/mp4','\0\0\0\x0cftypisom']]){
    assert(mediaSignature(mime,Buffer.from(header)));
    assert(!mediaSignature(mime,Buffer.from('<html>nothing</html>')));
    assert(!mediaSignature(mime,Buffer.concat([Buffer.from(header),Buffer.alloc(4194304)])));
  }
});

const profileId=randomUUID(),institutionId=randomUUID(),campusId=randomUUID(),role='TEACHER';
const header={token:'synthetic-only',requestId:randomUUID(),profileId,institutionId,role};
const ride={requestId:randomUUID(),campusId,recorded:Date.now(),op:'ride',trip:randomUUID(),
  route:randomUUID(),student:randomUUID(),mark:'Boarded'};
const receipt={profileId,institutionId,campusId,role,requestId:ride.requestId,recorded:ride.recorded,
  operation:'ride',digest:revision(ride)};
const actor={profileId,tenantId:institutionId,campusId,roleCode:role,allowedCampusIds:[campusId]} as TenantAccessProfile;

for(const roleCode of ['COMPANY_CEO','COMPANY_ASSOCIATE','CHAIRMAN','CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN',
  'PRINCIPAL','VICE_PRINCIPAL','TEACHER','STUDENT','PARENT','HR_ADMIN','LIBRARIAN','SECURITY','DRIVER','ATTENDANT',
  'HOSTEL_WARDEN','STORE_MANAGER','HEALTH_OFFICER','TECHNICIAN','VENDOR']){
  test('offline facilities boundaries: '+roleCode,async()=>{
    const a={...actor,roleCode,roleCodes:[roleCode],isCompanyRole:roleCode.startsWith('COMPANY_'),
      permissions:['facilities.view'],disabledFeatures:new Set<string>()};
    assert.throws(()=>rights({...a,permissions:[]}));
    assert.throws(()=>rights({...a,disabledFeatures:new Set(['FACILITIES'])}));
    if(['PARENT','STUDENT','VENDOR'].includes(roleCode))assert.throws(()=>rights(a));
    else assert.equal(rights(a).manage,false);
    const scoped={...receipt,role:roleCode};
    for(const mismatch of [{campusId:randomUUID()},{profileId:randomUUID()},{institutionId:randomUUID()},{role:'OTHER'}])
      await assert.rejects(workflowTransaction({...scoped,...mismatch},a,async()=>{}),SetupConflict);
    if(a.isCompanyRole)await assert.rejects(workflowTransaction(scoped,a,async()=>{}),SetupConflict);
  });
}

test('offline operation allowlist, scope and payload bounds',async()=>{
  assert(workflowBatch.safeParse({...header,items:[ride]}).success);
  for(const items of [[],[ride,ride],[{...ride,op:'publish'}],[{...ride,token:'wrong'}],[{...ride,mark:'unknown'}]])
    assert(!workflowBatch.safeParse({...header,items}).success);
  for(const change of [{role:'PARENT'},{institutionId:randomUUID()},{campusId:randomUUID()},{profileId:randomUUID()}])
    await assert.rejects(workflowTransaction({...receipt,...change},actor,async()=>{}),SetupConflict);
  assert.equal(revision({values:{a:1,b:2}}),revision({values:{b:2,a:1}}));
});

test('offline school actions reject scope injection, edits and oversized answers',()=>{
  const common={campusId,requestId:randomUUID(),recorded:Date.now()};
  const submit={...common,op:'homework',studentId:randomUUID(),homeworkId:randomUUID(),revision:1,attempt:null,
    version:null,change:{action:'submit',answer:'Answer'}};
  const assignment={title:'Reading',courseId:randomUUID(),sectionId:randomUUID(),dueAt:null};
  const publish={...common,op:'publishWork',assignment};
  const leave={...common,op:'employeeLeave',leaveType:'CASUAL',totalDays:1,reason:'',fromDate:'2027-01-04',toDate:'2027-01-04'};
  const valid=(item:unknown)=>workflowBatch.safeParse({...header,items:[item]}).success;
  for(const item of [submit,publish,leave,{...submit,change:{action:'review',feedback:'Good',marks:null,outcome:'Reviewed'}}])assert(valid(item));
  for(const item of [{...leave,staffId:randomUUID()},{...publish,assignment:{...assignment,homeworkId:randomUUID()}},
    {...submit,change:{...submit.change,studentId:randomUUID()}},{...submit,change:{...submit.change,file:'a'.repeat(140001)}}])assert(!valid(item));
});

test('Postgres receipts: rollback, concurrent duplicate and altered replay',{skip:!process.env.GG_TEST_RECEIPTS},async()=>{
  try{
    for(const operation of ['ride','homework','publishWork','employeeLeave'])
      await assert.rejects(workflowTransaction({...receipt,operation},actor,async()=>{throw Error('interrupted');}),/interrupted/);
    let calls=0;
    const results=await Promise.allSettled([1,2].map(()=>workflowTransaction(receipt,actor,async()=>{calls++;})));
    assert.equal(calls,1);
    assert(results.some(x=>x.status==='rejected'&&x.reason instanceof Confirmed));
    await assert.rejects(workflowTransaction({...receipt,digest:'different'},actor,async()=>{}),SetupConflict);
  }finally{
    await db.query('DELETE FROM offline_workflow_receipts WHERE institution_id=$1 AND campus_id=$2 AND profile_id=$3 AND request_id=$4',
      [institutionId,campusId,profileId,receipt.requestId]);
    await db.end();
  }
});
