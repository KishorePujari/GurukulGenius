import test from 'node:test';
import assert from 'node:assert/strict';
import {mobileMessage} from '../src/services/firebase-push.js';

test('mobile push never copies private content or external navigation',()=>{
  const input={channel:'PUSH' as const,priority:'HIGH' as const,notificationId:'x',institutionId:'y',
    title:'private',body:'private',recipient:{profileId:'p'},payloadJson:{
      deep_link:'https://example.org',notificationCode:'TRANSPORT_ALERT',position:'private'
    }};
  const message=mobileMessage(input,['test']);
  assert.equal(message.data?.deep_link,'notifications_communication.html');
  assert.equal(message.android?.ttl,900000);
  assert.equal(message.apns?.payload.aps.sound,'default');
  assert.ok(!JSON.stringify(message).includes('private'));
  input.payloadJson.deep_link='transport.html';
  assert.equal(mobileMessage(input,[]).data?.deep_link,'transport.html');
  input.payloadJson.deep_link='fees_collections.html';
  assert.equal(mobileMessage(input,[]).data?.deep_link,'fees_collections.html');
});
