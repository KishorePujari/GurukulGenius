import test from 'node:test';
import assert from 'node:assert/strict';
import {kit,progress,rights,returnLines} from '../src/services/distribution.js';

const item={label:'Sports shirt',category:'Uniforms' as const,skus:['XS','M'],quantity:2};
test('exchange requires the held size and a valid alternate, including damaged returns',()=>{
  const held=[{sku:'XS',quantity:2},{sku:'XS',quantity:-1}];
  const p={sku:'XS',quantity:1,damaged:true,replacement:'M'};
  assert.deepEqual(returnLines([item],held,p),[{sku:'XS',delta:0,damaged:1},{sku:'M',delta:-1,damaged:0}]);
  assert.throws(()=>returnLines([item],held,{...p,quantity:2}));
  assert.throws(()=>returnLines([item],held,{...p,replacement:'SHOE'}));
  assert.throws(()=>returnLines([item],held,{...p,replacement:'XS'}));
});
test('vendor is limited to fulfilment even with extra grants',()=>{
  const profile={roleCode:'VENDOR',campusId:'main',disabledFeatures:new Set<string>(),
    permissions:['store.view','store.manage','store.vendors','store.returns','store.fulfil','fees.view']} as Parameters<typeof rights>[0];
  const r=rights(profile);
  assert.ok(r.vendor&&r.distribute&&!r.manage&&!r.returns&&!r.vendors&&!r.fees);
  assert.throws(()=>rights({...profile,campusId:null}));
});
test('alternate sizes share one remaining quantity',()=>{
  const first=[{sku:'XS',quantity:1}];
  assert.equal(progress([item],first,[{sku:'M',quantity:1}])[0].given,2);
  assert.throws(()=>progress([item],first,[{sku:'M',quantity:2}]));
  assert.throws(()=>progress([item],[],[{sku:'UNKNOWN',quantity:1}]));
  assert.throws(()=>progress([item],[],[...first,...first]));
});
test('kit validation rejects repeated products and invalid fees',()=>{
  const p={name:'Summer',section:'12345678-1234-4234-8234-123456789abc',items:[item]};
  assert.equal(kit.parse(p).fee,undefined);
  assert.throws(()=>kit.parse({...p,items:[item,{...item,skus:[' m ']}]}));
  assert.throws(()=>kit.parse({...p,fee:{amount:-1,due:'2026-04-01'}}));
});
test('family stays read only even with staff grants; fees are optional',()=>{
  const a={roleCode:'PARENT',permissions:['store.view','store.manage','store.distribute','fees.plan.manage'],
    disabledFeatures:new Set<string>()} as Parameters<typeof rights>[0];
  for(const roleCode of ['PARENT','STUDENT']){
    const r=rights({...a,roleCode});
    assert.ok(r.family&&!r.manage&&!r.distribute&&!r.charge);
  }
  assert.throws(()=>rights({...a,disabledFeatures:new Set(['SCHOOL_STORE'])}));
  assert.throws(()=>rights({...a,permissions:[]}));
  const staff=rights({...a,roleCode:'SUPER_ADMIN',disabledFeatures:new Set(['FEES_MANAGEMENT'])});
  assert.ok(staff.manage&&staff.distribute&&!staff.charge);
});
