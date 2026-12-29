import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {productionAsset} from '../../shared/release-web.mjs';

const browser=await chromium.launch({channel:'chrome'});
try{
  for(const platform of ['android','ios']){
    const page=await browser.newPage({userAgent:platform==='android'?'GGAndroidShell/92':'iOS'});
    await page.clock.setFixedTime(new Date('2026-12-24T08:00:00Z'));
    await page.route('https://school.test/**',r=>r.fulfill({contentType:'text/html',body:'<body><main id="roleHome"></main></body>'}));
    await page.goto('https://school.test/');
    await page.evaluate(platform=>{
      window.GG_CONFIG={nativeApp:true,API_ROOT:location.origin,API_V1_ROOT:location.origin+'/v1'};
      window.GGSession={};
      const active={tenantId:'first',profileId:'a',roleCode:'TEACHER',campusId:'north'};
      window.second={tenantId:'second',profileId:'b',tenantName:'School B',roleCode:'PARENT',campusId:'south'};
      localStorage.gg_auth=JSON.stringify({session:'ref',activeProfile:active});
      window.GGShell={getActiveProfile:()=>active,getSessionToken:()=>'ref',api:x=>x,canSync:()=>false};
      const records=new Map();
      function record(raw){
        const q=JSON.parse(raw),k=JSON.stringify([q.scope,q.session,q.epoch,q.ward,q.resource]);
        if(q.op==='remove')records.delete(k);
        if(q.op==='put')records.set(k,q);
        return records.get(k)||{};
      }
      if(platform==='ios')window.webkit={messageHandlers:{ggRecords:{postMessage:async raw=>record(raw)}}};
      else window.prompt=(op,raw)=>{
        if(op!=='gg:records')throw Error();
        queueMicrotask(()=>GGRecordReply(JSON.parse(raw).id,record(raw)));
        return 'ok';
      };
      const now=Date.now();
      window.advance=()=>{const t=Date.now()+16*60000;Date.now=()=>t;};
      const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date(now));
      window.requests=[];
      window.fetch=async(url,o)=>{
        const input=JSON.parse(o.body);
        requests.push(input);
        if(requests.length===3)return Response.json({ok:false},{status:403});
        const item=(id,title)=>({id,title,body:'<b>Text only</b>',revision:'a'.repeat(64),date:day});
        const homework=requests.length===1?{order:['h','old'],changed:[item('h','Read'),item('old','Removed')]}:
          {order:['h'],changed:[item('h','Revised')]};
        return Response.json({ok:true,profileId:'b',institutionId:'second',campusId:'south',role:'PARENT',day,
          groups:[{id:'child',campusId:'south',label:'Learner',homework,attendance:{order:['s'],changed:[item('s','Present')]}}]});
      };
    },platform);
    for(const name of ['session-sync','school-workspaces'])await page.addScriptTag({content:productionAsset(name+'.js').toString()});
    await page.evaluate(async()=>{await GGSchools.prepare([second]);await GGSchools.prepare([second]);});
    assert.equal(await page.evaluate(()=>requests.length),1);
    await page.context().setOffline(true);
    await assert.rejects(page.evaluate(()=>GGSchools.open({...second,roleCode:'TEACHER'})));
    await assert.rejects(page.evaluate(()=>GGSchools.open({...second,tenantId:'first'})));
    await assert.rejects(page.evaluate(()=>GGSchools.open(second,'unlinked')));
    await page.evaluate(()=>GGSchools.open(second,'child'));
    assert.match(await page.textContent('dialog[open]'),/Learner/);
    await page.evaluate(()=>document.querySelector('dialog[open]').close());
    await page.locator('dialog').waitFor({state:'detached'});
    await page.evaluate(()=>GGSchools.open(second));
    assert.match(await page.textContent('dialog'),/Read.*Removed.*Present/);
    assert.equal(await page.locator('dialog b').count(),0);
    await page.evaluate(()=>document.querySelector('dialog').close());
    await page.context().setOffline(false);
    await page.evaluate(async()=>{advance();await GGSchools.prepare([second]);await GGSchools.open(second);});
    assert.equal(await page.evaluate(()=>requests[1].known[0].homework.length),2);
    assert.match(await page.textContent('dialog[open]'),/Revised/);
    assert.doesNotMatch(await page.textContent('dialog[open]'),/Removed/);
    await page.evaluate(()=>document.querySelector('dialog[open]').close());
    await assert.rejects(page.evaluate(()=>GGSchools.open({...second,campusId:'north'})));
    await page.evaluate(async()=>{advance();await GGSchools.prepare([second]);});
    await assert.rejects(page.evaluate(()=>GGSchools.open(second)));
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.gg_auth).activeProfile.profileId),'a');
    console.log(platform,'school isolation, revisions, removal and denial passed');
    await page.close();
  }
}finally{await browser.close();}
