import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {verifyAccount,open} from '../src/services/fee-credentials.js';

test('Read-only merchant verification; ciphertext bound to institution and alias',async t=>{
  const original=process.env;
  t.after(()=>{process.env=original;});
  process.env={...original,FEE_CREDENTIAL_KEY:randomBytes(32).toString('hex')};
  const school=randomUUID();
  const input={name:'transport',secret:'mock_secret',webhook:'mock-webhook-secret',key:'rzp_test_123456',allowLive:false};
  const calls:string[]=[];
  t.mock.method(globalThis,'fetch',async(_:string,options:RequestInit)=>{
    calls.push(options.method!);
    return Response.json({payment_links:[]});
  });
  await assert.rejects(verifyAccount(school,{...input,key:'rzp_live_123456'}));
  const record=await verifyAccount(school,input);
  assert.deepEqual(calls,['GET']);
  assert.equal(record.encrypted.includes(input.secret),false);
  assert.equal(open(school,input.name,record.encrypted).secret,input.secret);
  assert.throws(()=>open(randomUUID(),input.name,record.encrypted));
  assert.throws(()=>open(school,'another',record.encrypted));
  process.env.FEE_CREDENTIAL_KEY='';
  await assert.rejects(verifyAccount(school,input));
});
