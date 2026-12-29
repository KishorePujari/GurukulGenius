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
      window.jobs=new Map();
      window.GGBackground=async cmd=>{
        const old=jobs.get(cmd.kind);
        if(cmd.op==='status')return old?.id===cmd.id?old.state:'missing';
        if(cmd.op==='queue')jobs.set(cmd.kind,{...cmd,state:'pending'});
        return 'pending';
      };
      window.fetch=async(url,o)=>{
        const input=JSON.parse(o.body);
        requests.push(input);
        if(requests.length===3)return Response.json({ok:false},{status:403});
        const item=(id,title)=>({id,title,body:'<b>Text only</b>',revision:'a'.repeat(64),date:day});
        const homework=requests.length===1?{order:['h','old'],changed:[item('h','Read'),item('old','Removed')]}:
          {order:['h'],changed:[item('h','Revised')]};
        return Response.json({ok:true,profileId:'b',institutionId:'second',campusId:'south',role:'PARENT',day,
          offlineDays:2,groups:[{id:'child',campusId:'south',label:'Learner',homework,actions:['ticket'],attendance:{order:['s'],changed:[item('s','Present')]}},
            ...(requests.length===1?[{id:'sibling',campusId:'south',label:'Sibling',attendance:null,actions:['ticket'],
              homework:{order:['lesson'],changed:[item('lesson','Private sibling assignment')]}}]:[])]});
      };
    },platform);
    for(const name of ['session-sync','school-workspaces'])await page.addScriptTag({content:productionAsset(name+'.js').toString()});
    await page.evaluate(async()=>{await GGSchools.prepare([second]);await GGSchools.prepare([second]);});
    assert.equal(await page.evaluate(()=>requests.length),1);
    await page.context().setOffline(true);
    await assert.rejects(page.evaluate(()=>GGSchools.open({...second,roleCode:'TEACHER'})));
    await assert.rejects(page.evaluate(()=>GGSchools.open({...second,tenantId:'first'})));
    await assert.rejects(page.evaluate(()=>GGSchools.open(second,'unlinked')));
    await page.evaluate(async()=>{
      await GGSync.write('attendance-pending',{item:{requestId:'original'}},60000);
      await GGSchools.open(second,'child',[GGShell.getActiveProfile(),second]);
    });
    assert.match(await page.textContent('dialog[open]'),/Learner/);
    assert.doesNotMatch(await page.textContent('dialog[open]'),/Private sibling assignment/);
    const send=async title=>{
      await page.getByRole('button',{name:'Ask for help'}).click();
      await page.getByLabel('Subject').fill(title);
      await page.getByLabel('Message').fill('Please call');
      await page.getByRole('button',{name:'Send request'}).click();
      await page.getByText(/Waiting to send/).waitFor({timeout:3000});
    };
    await send('First request');
    await page.getByLabel('Child').selectOption('1');
    await page.locator('dialog[open] h3',{hasText:'Sibling'}).waitFor();
    assert.doesNotMatch(await page.textContent('dialog[open]'),/Present|Removed/);
    assert.doesNotMatch(await page.textContent('dialog[open]'),/First request/);
    await send('Second request');
    assert.deepEqual(await page.evaluate(()=>[...jobs.values()].map(j=>[j.body.profileId,j.body.workspace.profileId,j.body.items[0].studentId])),
      [['a','b','child'],['a','b','sibling']]);
    await page.evaluate(()=>{jobs.get('workspace1').state='ok';return GGSchools.ready();});
    await page.waitForFunction(async()=>(await GGSync.read('draft:workspace-v1'))?.jobs.length===1);
    assert.equal(await page.evaluate(async()=>(await GGSync.read('draft:workspace-v1')).jobs[0].group),'child');
    await page.waitForFunction(async()=>(await GGSync.read('feed:school:v1:selection'))?.chosen==='sibling');
    await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
    await page.locator('dialog').waitFor({state:'detached'});
    await page.evaluate(()=>GGSchools.restoreSelection([GGShell.getActiveProfile(),second]));
    await page.locator('dialog[open] h3',{hasText:'Sibling'}).waitFor({timeout:3000});
    await page.getByLabel('School, campus or role').selectOption('0');
    await page.locator('dialog').waitFor({state:'detached'});
    assert.equal(await page.evaluate(async()=>(await GGSync.read('attendance-pending')).item.requestId),'original');
    await page.evaluate(()=>GGSchools.open(second));
    assert.match(await page.textContent('dialog'),/Read.*Removed.*Present/);
    assert.equal(await page.locator('dialog b').count(),0);
    await page.evaluate(async()=>{
      document.querySelector('dialog').close();
      await GGSchools.open(second,'sibling');
      advance();
    });
    await page.context().setOffline(false);
    await page.locator('dialog').waitFor({state:'detached',timeout:4000});
    await assert.rejects(page.evaluate(()=>GGSchools.open(second,'sibling')));
    await page.evaluate(()=>GGSchools.open(second));
    assert.equal(await page.evaluate(()=>requests[1].known[0].homework.length),2);
    assert.match(await page.textContent('dialog[open]'),/Revised/);
    assert.doesNotMatch(await page.textContent('dialog[open]'),/Removed/);
    await page.evaluate(()=>document.querySelector('dialog[open]').close());
    await assert.rejects(page.evaluate(()=>GGSchools.open({...second,campusId:'north'})));
    await page.evaluate(async()=>{advance();await GGSchools.prepare([second]);});
    await assert.rejects(page.evaluate(()=>GGSchools.open(second)));
    await page.evaluate(async()=>{
      const key='feed:school:v1:'+JSON.stringify(['second','b','south','PARENT']);
      await GGSync.write(key,{scope:key.slice('feed:school:v1:'.length),offlineDays:1,
        expires:Date.now()+86400001,groups:[]},86400001);
    });
    await assert.rejects(page.evaluate(()=>GGSchools.open(second)));
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.gg_auth).activeProfile.profileId),'a');
    console.log(platform,'school isolation, revisions, removal and denial passed');
    await page.close();
  }
}finally{await browser.close();}
