import test from 'node:test';
import assert from 'node:assert/strict';
import { paymentMode,verifyLink } from '../src/services/billing.js';
import { configuredChannels,deliveryRequest } from '../src/services/invite-provider.js';

test('production keys alone cannot turn on live payments',()=>{
  const e={RAZORPAY_KEY_ID:'rzp_live_example',RAZORPAY_KEY_SECRET:'example'};
  assert.equal(paymentMode(e),'disabled');
  assert.equal(paymentMode({...e,BILLING_ALLOW_LIVE:'true'}),'live');
  assert.equal(paymentMode({...e,RAZORPAY_KEY_ID:'rzp_test_example'}),'test');
  assert.equal(paymentMode({}),'disabled');
});

test('only matching verified links can settle an invoice',()=>{
  const p={provider:'plink_ABC',reference:'example',amount:12345};
  const link={id:p.provider,reference_id:p.reference,amount:p.amount,amount_paid:p.amount,
    status:'paid',currency:'INR',short_url:'https://rzp.io/i/example'};
  assert.equal(verifyLink(p,link).status,'paid');
  for (const change of [{amount:100},{amount_paid:100},{currency:'USD'},{reference_id:'other'},
    {id:'plink_other'},{short_url:'https://rzp.io.example.org/i/example'}]) {
    assert.throws(()=>verifyLink(p,{...link,...change}));
  }
});

test('invitation delivery requires configured channels, private credentials and HTTPS',()=>{
  const e={INVITE_WEB_ROOT:'https://school.example/',INVITE_CHANNELS:'SMS,WHATSAPP,EMAIL',
    TWILIO_ACCOUNT_SID:'AC'+'a'.repeat(32),TWILIO_AUTH_TOKEN:'example',TWILIO_SMS_FROM:'+15555550100',
    TWILIO_WHATSAPP_FROM:'+15555550101',TWILIO_WHATSAPP_CONTENT_SID:'HXexample',
    SENDGRID_API_KEY:'example',SENDGRID_FROM:'invites@example.org'};
  assert.deepEqual(configuredChannels(e,''),['MANUAL']);
  assert.deepEqual(configuredChannels({...e,INVITE_WEB_ROOT:'http://example.org'},'x'.repeat(32)),['MANUAL']);
  assert.deepEqual(configuredChannels(e,'x'.repeat(32)),['MANUAL','EMAIL','SMS']);
  const job={channel:'SMS',destination:'9123456780',key:'ref'};
  const url='https://school.example/activate_user.html#example';
  const sms=deliveryRequest(job,url,e);
  assert.equal(new URLSearchParams(sms.body).get('To'),'+919123456780');
  assert.throws(()=>deliveryRequest({...job,channel:'WHATSAPP'},url,e),/Unsupported/);
  const mail=deliveryRequest({...job,channel:'EMAIL',destination:'parent@example.org'},url,e);
  assert.equal(mail.endpoint,'https://api.sendgrid.com/v3/mail/send');
  assert.ok(String(mail.body).includes(url));
});
