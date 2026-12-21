import test from 'node:test';
import assert from 'node:assert/strict';
import {InboxSignals} from '../src/services/inbox-events.js';

test('inbox changes fan out only to subscribed devices for the exact tenant and profile',()=>{
  const signals=new InboxSignals();
  const calls:string[]=[];
  const off=signals.subscribe('a','parent',()=>calls.push('phone'));
  signals.subscribe('a','parent',()=>calls.push('web'));
  signals.subscribe('b','parent',()=>calls.push('other institution'));
  signals.subscribe('a','teacher',()=>calls.push('other profile'));
  signals.changed('a:parent');
  off();
  signals.changed('a:parent');
  assert.deepEqual(calls,['phone','web','web']);
  signals.reconnect();
  assert.deepEqual(calls.slice(3),['web','other institution','other profile']);
});
