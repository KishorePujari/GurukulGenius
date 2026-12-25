import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {dashboardPatch} from '../src/middleware/row-sync.js';
import {productionAsset} from '../../shared/release-web.mjs';

const code=productionAsset('dashboard-sync.js').toString();
const scope=['school','parent','','child'];
const layout={actions:['homework_parent'],widgets:['homework']};
function fixture(){
  let owner=JSON.stringify(['origin','session','school','parent','PARENT','site','child']);
  let epoch='1',row:any,incremental=true;
  const store={read:async()=>structuredClone(row),remove:async()=>{row=null;},
    save:async(value:unknown)=>{row=structuredClone(value);}};
  const window:any={
    GGSync:{nativeRecords:true,identity:()=>owner,vault:async()=>store},
    GGShell:{getActiveProfile:()=>({tenantId:'school',profileId:'parent',roleCode:'PARENT',campusId:'site'}),
      canOpen:()=>true,runtimeEnabled:()=>incremental}
  };
  runInNewContext(code,{window,crypto:globalThis.crypto,TextEncoder,localStorage:{getItem:()=>epoch}});
  const session=()=>window.GGDashboardSync(undefined,()=>true);
  const response=(header:string,count:number,campusId='site')=>{
    const body={current:layout,available:layout,campuses:[],campusId,studentId:'child',
      data:{homework:{count}},periods:[],serverTime:new Date().toISOString()};
    return JSON.parse(JSON.stringify(dashboardPatch(body,header,scope)));
  };
  return {session,response,record:()=>row,disable:()=>{incremental=false;},
    change:()=>{owner=owner.replace('child','other');},revoke:()=>{epoch='2';}};
}

test('full refresh respects the compatibility switch and never rolls back across campuses',async()=>{
  const f=fixture(),s=await f.session();
  await s.accept(f.response('d1',2),()=>{});
  f.disable();
  assert.equal(s.header(),'d1');
  await s.accept(f.response(s.header(),5,'new-campus'),()=>{});
  assert.equal(f.record().copies.length,1);
  assert.equal((await f.session()).saved.campusId,'new-campus');
  f.record().copies[0].packet.digest='corrupt';
  assert.equal((await f.session()).saved,null);
});

test('dashboard downloads changed parts only and restores the previous verified version',async()=>{
  const f=fixture();
  let s=await f.session();
  assert.equal(s.header(),'d1');
  await s.accept(f.response(s.header(),3),()=>{});
  s=await f.session();
  assert.equal(s.saved.data.homework.count,3);
  assert.deepEqual(f.response(s.header(),3).parts,[null,null,null]);
  const packet=f.response(s.header(),1);
  assert.deepEqual(packet.parts,[null,{homework:{count:1}},null]);
  await s.accept(packet,()=>{});
  assert.equal((await f.session()).saved.data.homework.count,1);
  f.record().copies[0].packet.parts[1].homework.count=500;
  assert.equal((await f.session()).saved.data.homework.count,3);
  f.record().copies[1].time=0;
  assert.equal((await f.session()).saved,null);
});

test('invalid updates, render errors and changed scope cannot overwrite the baseline',async()=>{
  const f=fixture();
  const s=await f.session();
  await s.accept(f.response('d1',2),()=>{});
  const corrupt=f.response(s.header(),1);
  corrupt.parts[1].homework.count=4;
  await assert.rejects(s.accept(corrupt,()=>{}));
  await assert.rejects(s.accept(f.response('d1',9),()=>{throw Error('render');}));
  const wrong=f.response('d1',9);
  wrong.scope[3]='other';
  await assert.rejects(s.accept(wrong,()=>{}));
  assert.equal((await f.session()).saved.data.homework.count,2);
  f.change();
  assert.equal(s.saved,null);
  assert.equal((await f.session()).saved,null);
  await assert.rejects(s.accept(f.response('d1',7),()=>{}));
});

test('denial removes both copies and revocation invalidates in-flight work',async()=>{
  const f=fixture(),s=await f.session();
  await s.accept(f.response('d1',2),()=>{});
  await s.deny();
  assert.equal((await f.session()).saved,null);
  f.revoke();
  await assert.rejects(s.accept(f.response('d1',3),()=>{}));
});
