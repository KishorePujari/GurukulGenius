import test from 'node:test';
import assert from 'node:assert/strict';
import {syncHealth} from '../src/services/sync-telemetry-service.js';

test('sync counts use only the active institution and require company monitoring permission', async()=>{
  const access={tenantId:'school-a',isCompanyRole:true,permissions:['capability.software.manage'],
    disabledFeatures:new Set<string>(),accountId:'user',profileId:'profile',campusId:null,
    allowedCampusIds:[],roleCode:'COMPANY_CEO',roleCodes:['COMPANY_CEO'],isInstitutionAdminRole:false};
  const calls:string[]=[];
  const queue={events:0,waiting:1,retrying:2,final:0,truncated:false};
  const read=async(school:string)=>{calls.push(school);return queue;};
  assert.equal(await syncHealth({...access,isCompanyRole:false},read),null);
  assert.equal(await syncHealth({...access,permissions:['access_control.manage']},read),null);
  assert.equal(await syncHealth({...access,tenantId:''},read),null);
  assert.equal(await syncHealth(access,read),queue);
  assert.deepEqual(calls,['school-a']);
});
