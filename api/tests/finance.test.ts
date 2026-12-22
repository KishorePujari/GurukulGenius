import test from 'node:test';
import assert from 'node:assert/strict';
import {financeRights,dashboard} from '../src/services/finance.js';
import {pull,bankRows} from '../src/services/settlements.js';

test('finance requires institution-wide access, feature and grants',()=>{
  const a={roleCode:'SUPER_ADMIN',permissions:['fees.finance.view'],disabledFeatures:new Set<string>()} as Parameters<typeof financeRights>[0];
  assert.deepEqual(financeRights(a),{manage:false,close:false});
  assert.throws(()=>financeRights({...a,roleCode:'CAMPUS_ADMIN'}));
  assert.throws(()=>financeRights({...a,permissions:['fees.finance.manage']}));
  assert.throws(()=>financeRights({...a,disabledFeatures:new Set(['FEES_MANAGEMENT'])}));
});
test('bank import normalizes references before duplicate detection',()=>{
  const r={day:'2026-01-10',utr:'test123',amount:100};
  assert.equal(bankRows.parse([r])[0].utr,'TEST123');
  assert.throws(()=>bankRows.parse([r,{...r,utr:' TEST123 '}]));
  assert.throws(()=>bankRows.parse([{...r,amount:0}]));
});
test('read-only settlement import uses settlement day and rejects other currencies',async t=>{
  const item={entity_id:'pay_Test',type:'payment',amount:10000,credit:9764,debit:0,fee:236,tax:36,
    created_at:1767225600,settled_at:1767312000,settlement_id:'setl_Test',currency:'INR'};
  t.mock.method(globalThis,'fetch',async(url:string,options:RequestInit)=>{
    assert.equal(options.method,'GET');
    return Response.json(url.includes('combined')?{items:[item]}:
      {id:'setl_Test',amount:9764,utr:'TEST1234',created_at:item.settled_at,status:'processed'});
  });
  const read=()=>pull('2026-01-02',{key:'dummy',secret:'dummy'});
  const report=await read();
  assert.equal(report.lines[0].day,'2026-01-02');
  assert.equal(report.lines[0].net,9764);
  assert.equal(report.settlements[0].utr,'TEST1234');
  item.currency='USD';
  await assert.rejects(read());
});
test('acceptance does not carry forward when bank evidence changes',()=>{
  const row={merchant:'m',utr:'TEST1',issue:'Bank amount mismatch',bank:50,amount:60,deposited:true,settled:true,status:'processed'};
  const raw={campuses:[],lines:[],deposits:[row],notes:[],last:undefined} as unknown as Parameters<typeof dashboard>[0];
  const issue=dashboard(raw).items[0].key;
  raw.notes.push({issue,state:'Accepted',note:'Evidence'});
  assert.equal(dashboard(raw).open,0);
  const previous=dashboard(raw).version;
  raw.notes[0].updated='2026-01-02T10:00:00Z';
  assert.notEqual(dashboard(raw).version,previous);
  row.bank=40;
  assert.equal(dashboard(raw).open,1);
});
