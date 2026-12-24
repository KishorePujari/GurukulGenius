import test from 'node:test';
import assert from 'node:assert/strict';
import {mobileMessage} from '../src/services/firebase-push.js';

test('FCM invalidation is scoped to the queue recipient, stable across retries and allowlisted',()=>{
  const input={channel:'PUSH' as const,priority:'HIGH' as const,notificationId:'delivery',institutionId:'school',
    title:'private',body:'private',recipient:{profileId:'profile'},payloadJson:{notificationCode:'HOMEWORK_POSTED'}};
  const hint=()=>mobileMessage(input,[]).data?.gg_refresh;
  const first=hint();
  assert.match(first!,/^homework:[0-9a-f]{32}:[0-9a-f]{32}$/);
  assert.equal(first,hint());
  assert.equal(mobileMessage(input,[]).apns?.payload.aps.contentAvailable,true);
  input.institutionId='other';
  assert.notEqual(hint(),first);
  input.institutionId='school';
  input.recipient.profileId='another';
  assert.notEqual(hint(),first);
  for(const [code,scope] of Object.entries({TIMETABLE_PUBLISHED:'timetable',TIMETABLE_COVER:'timetable',
    ATTENDANCE_REMINDER:'roster',NOTICE_PUBLISHED:'notices',DIRECT_MESSAGE:undefined})){
    input.payloadJson.notificationCode=code;
    assert.equal(hint()?.split(':')[0],scope);
  }
});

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
