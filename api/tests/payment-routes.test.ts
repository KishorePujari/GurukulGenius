import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {destination,accountRights} from '../src/services/payment-routes.js';
import {accounts,refreshPayment} from '../src/services/fees-gateway-service.js';
import type {Rule} from '../src/repositories/payment-routes.js';
import type {Intent} from '../src/repositories/fee-payments.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

const school=randomUUID(),campus=randomUUID();
test('Only authorized finance managers access account settings',()=>{
  const actor={roleCode:'SUPER_ADMIN',permissions:['fees.accounts.manage'],disabledFeatures:new Set()} as TenantAccessProfile;
  assert.equal(accountRights(actor),true);
  assert.equal(accountRights({...actor,roleCode:'CAMPUS_ADMIN'}),false);
  for(const change of [{permissions:['fees.manage']},{roleCode:'PARENT'},{disabledFeatures:new Set(['FEES_MANAGEMENT'])}])
    assert.throws(()=>accountRights({...actor,...change}));
});
test('Priority, unavailable accounts, mixed destinations and pinned key changes',async t=>{
  const original=process.env;
  t.after(()=>{process.env=original;});
  const entry=(id:string)=>({key:'rzp_test_'+id,secret:'mock',webhook:'local-test-signature'});
  process.env={...original,FEE_RAZORPAY_SCHOOLS:JSON.stringify({[school]:entry('original')}),
    FEE_RAZORPAY_ACCOUNTS:JSON.stringify({[school]:{one:entry('1'),two:entry('2'),three:entry('3'),four:entry('4')}})};
  const directory=accounts().get(school)!;
  const rules:Rule[]=[];
  const add=(local:boolean,category:string,merchant:string)=>rules.push({campus:local?campus:null,category,merchant,
    state:'Active',fingerprint:directory.get(merchant)?.fingerprint} as Rule);
  const resolve=(...names:string[])=>destination(rules,directory,names.map(name=>({name})))?.merchant;
  assert.equal(resolve('Tuition'),'legacy');
  add(false,'','one');
  assert.equal(resolve('Tuition'),'one');
  add(false,'bus fee','two');
  assert.equal(resolve(' BUS   FEE '),'two');
  add(true,'','three');
  assert.equal(resolve('Bus fee','Tuition'),'three');
  add(true,'bus fee','four');
  assert.equal(resolve('Bus fee'),'four');
  assert.equal(resolve('Bus fee','Tuition'),undefined);
  assert.equal(destination(rules,accounts().get(randomUUID()),[{name:'Tuition'}]),undefined);
  directory.delete('four');
  assert.equal(resolve('Bus fee'),undefined);
  rules[3].merchant='inherit';
  assert.equal(resolve('Bus fee'),'three');
  rules[3].merchant='blocked';
  assert.equal(resolve('Bus fee'),undefined);
  await assert.rejects(refreshPayment({school,merchant:'one',mode:'test',fingerprint:'old'} as Intent,true),/configuration changed/);
});
