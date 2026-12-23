import test from 'node:test';
import {eligibleTrips} from '../src/services/transport-relay.js';

test('relay excludes ended, absent and dropped-off riders',()=>{
  assert.deepEqual(eligibleTrips([{trip:null},{trip:'a',events:[{mark:'Absent'}]},
    {trip:'b',events:[{mark:'Boarded'},{mark:'Alighted'}]},
    {trip:'c',events:[]},{trip:'d',events:[{mark:'Boarded'}]}]),['c','d']);
});
import assert from 'node:assert/strict';
import {access,validMark,fits,warnings,route,orderedStops} from '../src/services/transport.js';
import {randomUUID} from 'node:crypto';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

function actor(roleCode:string,permissions:string[]):TenantAccessProfile {
  return {roleCode,permissions,disabledFeatures:new Set(),accountId:'a',profileId:'p',tenantId:'t',campusId:'c',
    allowedCampusIds:['c'],roleCodes:[roleCode],isCompanyRole:false,isInstitutionAdminRole:false};
}

test('only crew can share positions and families cannot manage',()=>{
  const all=['transport.view','transport.manage','transport.operate'];
  const driver=actor('DRIVER',all);
  access(driver,'position');
  assert.throws(()=>access(driver,'route'));
  assert.throws(()=>access(actor('PARENT',all),'roster'));
  assert.throws(()=>access(actor('COMPANY_CEO',all),'position'));
  assert.throws(()=>access({...driver,disabledFeatures:new Set(['TRANSPORT_MANAGEMENT'])},'list'));
});
test('arrival sequence follows the timetable for each direction and preserves tied stop order',()=>{
  const stops=[{name:'A',pickup:'07:00',drop:'17:00'},{name:'B',pickup:'07:30',drop:'16:00'},
    {name:'C',pickup:'07:30',drop:'15:30'}];
  assert.deepEqual(orderedStops(stops,'Drop').map(s=>s.name),['C','B','A']);
  assert.deepEqual(orderedStops(stops,'Pickup').map(s=>s.name),['A','B','C']);
  assert.throws(()=>access(actor('PARENT',['transport.view','transport.manage']),'arrive'));
  assert.throws(()=>access(actor('DRIVER',['transport.view','transport.operate']),'journeys'));
});
test('seats count by direction; marks cannot skip boarding',()=>{
  assert.ok(fits([{direction:'Pickup'},{direction:'Drop'}],1));
  assert.ok(!fits([{direction:'Both'},{direction:'Drop'}],1));
  assert.ok(validMark('Boarded','Alighted'));
  assert.ok(!validMark(undefined,'Alighted'));
  assert.ok(!validMark('Absent','Boarded'));
});
test('document warning window and unique stops',()=>{
  assert.deepEqual(warnings({a:'2026-01-31',b:'2026-02-01',c:'2025-12-31'},'2026-01-01').map(x=>x.days),[-1,30]);
  const stop={name:'Gate',pickup:'08:00',drop:'16:00'};
  const r={name:'East',driver:randomUUID(),vehicle:randomUUID(),licence:'2028-01-01',stops:[stop]};
  route.parse(r);
  assert.throws(()=>route.parse({...r,stops:[stop,{...stop,name:' gate '}]}));
});
