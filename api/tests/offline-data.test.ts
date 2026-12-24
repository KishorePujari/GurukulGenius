import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {delta,downloadSchema} from '../src/services/offline-data.js';

test('offline manifest omits unchanged text and drops removed IDs',()=>{
  const row={id:randomUUID(),title:'Homework',body:'Practice',date:new Date().toISOString(),until:null};
  const other={...row,id:randomUUID()};
  const versions=delta([row,other],[]).changed.map(({id,revision})=>({id,revision}));
  assert.deepEqual(delta([other],versions),{order:[other.id],changed:[]});
  const modified=delta([{...row,body:'Revision'},other],versions);
  assert.equal(modified.changed.length,1);
  assert.notEqual(modified.changed[0].revision,versions[0].revision);
  assert.deepEqual(delta([],versions),{order:[],changed:[]});
});

test('download input rejects extra feeds, content, excessive and malformed revisions',()=>{
  const body={profileId:randomUUID(),institutionId:randomUUID(),campusId:null,role:'PARENT',ward:randomUUID()};
  const record={id:randomUUID(),revision:'a'.repeat(64)};
  assert(downloadSchema.safeParse({...body,homework:[record]}).success);
  for(const input of [{}, {payroll:[],notices:[]},{homework:[{...record,body:'text'}]},
    {homework:Array(21).fill(record)},{homework:[{...record,revision:'bad'}]}])
    assert(!downloadSchema.safeParse({...body,...input}).success);
});
