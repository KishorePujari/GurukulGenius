import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {workflowBatch,revision} from '../src/services/offline-workflows.js';
import {workflowTransaction,Confirmed} from '../src/repositories/offline-workflows.js';
import {SetupConflict} from '../src/repositories/onboarding.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';
import {db} from '../src/db.js';

const profileId=randomUUID(),institutionId=randomUUID(),campusId=randomUUID(),role='TEACHER';
const header={token:'synthetic-only',requestId:randomUUID(),profileId,institutionId,role};
const ride={requestId:randomUUID(),campusId,recorded:Date.now(),op:'ride',trip:randomUUID(),
  route:randomUUID(),student:randomUUID(),mark:'Boarded'};
const receipt={profileId,institutionId,campusId,role,requestId:ride.requestId,recorded:ride.recorded,
  operation:'ride',digest:revision(ride)};
const actor={profileId,tenantId:institutionId,campusId,roleCode:role,allowedCampusIds:[campusId]} as TenantAccessProfile;

test('offline operation allowlist, scope and payload bounds',async()=>{
  assert(workflowBatch.safeParse({...header,items:[ride]}).success);
  for(const items of [[],[ride,ride],[{...ride,op:'publish'}],[{...ride,token:'wrong'}],[{...ride,mark:'unknown'}]])
    assert(!workflowBatch.safeParse({...header,items}).success);
  for(const change of [{role:'PARENT'},{institutionId:randomUUID()},{campusId:randomUUID()},{profileId:randomUUID()}])
    await assert.rejects(workflowTransaction({...receipt,...change},actor,async()=>{}),SetupConflict);
  assert.equal(revision({values:{a:1,b:2}}),revision({values:{b:2,a:1}}));
});

test('Postgres receipts: rollback, concurrent duplicate and altered replay',{skip:!process.env.GG_TEST_RECEIPTS},async()=>{
  try{
    await assert.rejects(workflowTransaction(receipt,actor,async()=>{throw Error('interrupted');}),/interrupted/);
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
