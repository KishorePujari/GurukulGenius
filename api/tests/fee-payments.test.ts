import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHmac} from 'node:crypto';
import {feeRights} from '../src/services/manual-fees.js';
import {feeWebhook,merchants} from '../src/services/fees-gateway-service.js';
import {resolveLink} from '../src/services/billing.js';
import type {TenantAccessProfile} from '../src/services/tenant-access-service.js';

const school=randomUUID();
const config={key:'rzp_live_mock',secret:'mock',webhook:'mock-signature-key'};
test('fee checkout requires a parent, both permissions and enabled module',()=>{
  const a={roleCode:'PARENT',permissions:['fees.view','fees.pay'],disabledFeatures:new Set()} as TenantAccessProfile;
  assert.ok(feeRights(a,'checkout').pay);
  for (const change of [{roleCode:'STUDENT'},{roleCode:'SUPER_ADMIN'},{permissions:['fees.view']},
    {permissions:['fees.pay']},{disabledFeatures:new Set(['FEES_MANAGEMENT'])}])
    assert.throws(()=>feeRights({...a,...change},'checkout'));
});
test('live checkout requires per-school opt-in; webhook checks original bytes and school',async t=>{
  assert.equal(merchants(JSON.stringify({[school]:config})).size,0);
  const original=process.env;
  t.after(()=>{process.env=original;});
  process.env={...original,FEE_RAZORPAY_SCHOOLS:JSON.stringify({[school]:{...config,allowLive:true}})};
  const payload=Buffer.from('{"event":"ignored"}');
  const signature=createHmac('sha256',config.webhook).update(payload).digest('hex');
  assert.equal(await feeWebhook(school,payload,signature),true);
  assert.equal(await feeWebhook(randomUUID(),payload,signature),false);
  assert.equal(await feeWebhook(school,Buffer.from('{}'),signature),false);
});
test('status checks cannot create links; checkout uses exact paise and server reference',async t=>{
  const p={reference:randomUUID(),provider:null,amount:19999};
  const requests:RequestInit[]=[];
  t.mock.method(globalThis,'fetch',async(_:string,init:RequestInit)=>{
    requests.push(init);
    return Response.json(init.method==='GET'?{payment_links:[]}:{
      ...JSON.parse(String(init.body)),id:'plink_Test',amount_paid:0,status:'created',short_url:'https://rzp.io/i/test'
    });
  });
  assert.equal(await resolveLink(p,'key','secret','School fees',123,false),null);
  assert.equal(requests.length,1);
  assert.equal((await resolveLink(p,'key','secret','School fees',123,true))?.id,'plink_Test');
  assert.deepEqual(JSON.parse(String(requests[2].body)),{amount:p.amount,reference_id:p.reference,currency:'INR',
    description:'School fees',expire_by:123,accept_partial:false,notify:{email:false,sms:false}});
});
