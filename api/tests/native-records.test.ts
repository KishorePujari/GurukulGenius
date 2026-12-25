import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {randomUUID} from 'node:crypto';
import {productionAsset} from '../../shared/release-web.mjs';

const code=productionAsset('session-sync.js').toString();
for(const platform of ['android','ios']){
  test(platform+' encrypted record adapter binds reads, writes and revisions to one context',async()=>{
    const profile={tenantId:'school',profileId:'teacher',campusId:'north',roleCode:'TEACHER'};
    const auth={activeProfile:profile,session:'local-reference',isDemo:false};
    const root='https://gateway.example';
    const window:any={GGSession:{},GG_CONFIG:{nativeApp:true,API_ROOT:root,API_V1_ROOT:root+'/v1'}};
    let epoch='one',switched=false;
    const localStorage={getItem:(key:string)=>key==='gg_auth'?JSON.stringify(auth):key==='gg_read_epoch'?epoch:null};
    let row:any={},count=0,interrupt=false;
    const receive=(text:string)=>{
      count++;
      const q=JSON.parse(text);
      if(interrupt&&q.op==='get'){interrupt=false;throw Error('Interrupted');}
      if(q.resource==='draft:test')throw Error('Locked');
      assert.deepEqual(q.scope,[root,'school','teacher','north','TEACHER']);
      assert.equal(q.session,'local-reference');
      assert.equal(q.epoch,'one');
      if(q.op==='put'){
        if(q.revision && q.revision!==row.revision)throw Error('Stale');
        row={revision:randomUUID(),payload:q.payload,expires:q.expires};
      }
      if(switched)profile.campusId='south';
      return q.op==='get'?row:{};
    };
    if(platform==='android')window.prompt=(name:string,text:string)=>{
      assert.equal(name,'gg:records');
      const id=JSON.parse(text).id;
      const result=receive(text);
      queueMicrotask(()=>window.GGRecordReply(id,result));
      return 'ok';
    };
    else window.webkit={messageHandlers:{ggRecords:{postMessage:async(text:string)=>receive(text)}}};
    runInNewContext(code,{window,navigator:{userAgent:platform==='android'?'GGAndroidShell/92':''},
      TextEncoder,crypto:{randomUUID},localStorage,setTimeout,clearTimeout});
    const store=await window.GGSync.vault('feed:work:timetable');
    await assert.rejects(window.GGSync.read('draft:test'));
    const data={syncedAt:Date.now(),title:'Monday'};
    await store.save(data);
    const prior={};
    interrupt=true;
    assert.equal((await store.read(prior)).title,'Monday');
    await store.save(data,10000,prior);
    await assert.rejects(store.save(data,10000,prior));
    window.GGShell={runtimeEnabled:()=>true};
    const refresh=(query:string,send:Function)=>window.GGSync.incremental('week',query,'days',send,()=>true);
    const revision='a'.repeat(32);
    await refresh('week1',(header:string)=>{
      assert.equal(header,'v2');
      return {ok:true,ggParts:[[revision,{id:1}]]};
    });
    const reused=await refresh('week1',(header:string)=>{
      assert.equal(header,'v2,'+revision);
      return {ok:true,ggParts:[0]};
    });
    assert.equal(reused.days[0].id,1);
    await assert.rejects(refresh('week2',(header:string)=>{
      assert.equal(header,'v2');
      profile.campusId='south';
      return {ok:true,ggParts:[]};
    }),/Profile changed/);
    profile.campusId='north';
    const before=count;
    for(const key of ['tenantId','profileId','roleCode','campusId'] as const){
      const old=profile[key];
      profile[key]='changed';
      await assert.rejects(store.read());
      profile[key]=old;
    }
    epoch='two';
    await assert.rejects(store.read());
    assert.equal(count,before);
    epoch='one';
    switched=true;
    await assert.rejects(store.read());
    auth.isDemo=true;
    assert.equal(await window.GGSync.vault('teacher-roster'),null);
  });
}
