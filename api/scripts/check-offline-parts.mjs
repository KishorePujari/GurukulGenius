import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {productionAsset} from '../../shared/release-web.mjs';
const browser=await chromium.launch({channel:'chrome'});
try{
  for(const platform of ['android','ios']){
    const page=await browser.newPage({userAgent:platform==='android'?'GGAndroidShell/92':'iPhone'});
    await page.route('https://school.test/**',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}));
    await page.goto('https://school.test/');
    await page.evaluate(platform=>{
      window.GGSession={};
      window.GG_CONFIG={nativeApp:true,API_ROOT:location.origin,API_V1_ROOT:location.origin+'/v1'};
      localStorage.gg_auth=JSON.stringify({session:'a',activeProfile:{tenantId:'s',profileId:'p',roleCode:'PARENT',campusId:'c'}});
      localStorage.gg_active_ward_s_p='one';
      window.records=new Map();
      function run(raw){
        const q=JSON.parse(raw),key=q.ward+':'+q.resource;
        if(q.op==='remove')records.delete(key);
        if(q.op==='put'){
          if(new TextEncoder().encode(q.payload).length>1800000||window.interrupted&&key.includes(':part:'))return null;
          records.set(key,q);
        }
        return records.get(key)||{};
      }
      if(platform==='ios')window.webkit={messageHandlers:{ggRecords:{postMessage:async q=>{
        const r=run(q);if(!r)throw Error('interrupted');return r;
      }}}};
      else window.prompt=(_,raw)=>{GGRecordReply(JSON.parse(raw).id,run(raw));return 'ok';};
    },platform);
    await page.addScriptTag({content:productionAsset('session-sync.js').toString()});
    const result=await page.evaluate(async()=>{
      const feed='feed:homework',store=await GGSync.vault(feed);
      const data={rows:Array.from({length:800},(_,id)=>({id,body:'a'.repeat(3200)})),syncedAt:Date.now()};
      await store.save(data);
      const before=await store.read();
      window.interrupted=true;
      const stopped=await store.save(data).then(()=>false,()=>true);
      const after=await store.read();
      localStorage.gg_active_ward_s_p='two';
      const foreign=await GGSync.read(feed);
      localStorage.gg_active_ward_s_p='one';
      records.delete([...records.keys()].find(k=>k.includes(':part:')));
      return [before.rows.length,stopped,after.rows.length,foreign,await store.read()];
    });
    assert.deepEqual(result,[800,true,800,null,null]);
    console.log(platform,'large feed, interrupted write, missing part and child isolation passed');
    await page.close();
  }
}finally{await browser.close();}
