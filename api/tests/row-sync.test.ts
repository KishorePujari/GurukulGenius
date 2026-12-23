import test from 'node:test';
import assert from 'node:assert/strict';
import {packRows} from '../src/middleware/row-sync.js';
import {wardTrend} from '../src/services/ward-trends.js';

test('fresh authorized rows determine membership, order, duplicates and edited content',()=>{
  const rows=Array.from({length:20},(_,id)=>({id,title:'Test '+id,body:'a'.repeat(280)}));
  const initial=packRows({ok:true,rows},'v1') as {ggVersions:string[]};
  const header=['v1',...initial.ggVersions].join(',');
  const changed=[rows[18],rows[18],{...rows[1],title:'Changed'},...rows.slice(3,15)];
  const delta=packRows({ok:true,rows:changed,total:15},header) as {ggDelta:(number|[string,unknown])[];total:number};
  assert.equal(delta.total,15);
  assert.deepEqual(delta.ggDelta.map(part=>typeof part==='number'?rows[part]:part[1]),changed);
  assert.ok(JSON.stringify(delta).length+header.length<JSON.stringify(changed).length/2);
  for(const body of [{ok:false,rows},{ok:true,rows:[]},{ok:true,rows:rows.slice(0,1)}])
    assert.equal(packRows(body,header),body);
  assert.deepEqual(packRows({ok:true,rows},'v1,bad'),{ok:true,rows});
});

test('ward trend keeps daily rows separate, including half days and empty months',()=>{
  const days=[{date:'2026-02-01',present:1,late:1,halfDay:1,absent:1,leave:0,marked:4}];
  assert.equal(wardTrend(days,'2026-02').totals.attendancePercent,75);
  assert.equal(wardTrend(days,'2026-01').totals.totalMarked,0);
  assert.equal(wardTrend(days,'2026-02').daily.length,1);
});
