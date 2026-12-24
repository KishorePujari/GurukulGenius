import test from 'node:test';
import assert from 'node:assert/strict';
import {paymentMode} from '../src/services/billing.js';
import {verifyAccount} from '../src/services/fee-credentials.js';
import {firebaseMessaging} from '../src/services/firebase-client.js';

test('staging refuses live billing and merchant credentials before contacting the provider',async()=>{
  const config={DEPLOY_ENV:'staging',RAZORPAY_KEY_SECRET:'fixture',BILLING_ALLOW_LIVE:'true'};
  assert.equal(paymentMode({...config,RAZORPAY_KEY_ID:'rzp_live_fixture'}),'disabled');
  assert.equal(paymentMode({...config,RAZORPAY_KEY_ID:'rzp_test_fixture'}),'test');
  const original=process.env;
  try {
    process.env={...original,...config};
    await assert.rejects(verifyAccount('fixture',{name:'school',key:'rzp_live_fixture',
      secret:'fixture-key',webhook:'fixture-webhook-key',allowLive:true}),/Staging requires test/);
  } finally { process.env=original; }
});

test('Firebase rejects crossed deployment projects before initialization',async()=>{
  const original=process.env;
  try {
    for(const [stage,project] of [['staging','school-prod'],['production','school-staging'],['staging','']]){
      process.env={...original,DEPLOY_ENV:stage,GOOGLE_CLOUD_PROJECT:project};
      await assert.rejects(firebaseMessaging(),/project mismatch/);
    }
  } finally { process.env=original; }
});
