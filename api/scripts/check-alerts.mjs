import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {productionAsset} from '../../shared/release-web.mjs';

const browser=await chromium.launch({channel:'chrome'});
try{
  for(const width of [360,1366])for(const theme of ['light','dark'])for(const mode of ['accessible','neo']){
    const page=await browser.newPage({viewport:{width,height:800}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(3500);
    await page.setContent('<body class="dashboard-page" data-active-nav="notifications_communication" data-theme="'+theme+'" data-ui-mode="'+mode+'"></body>');
    await page.addStyleTag({content:productionAsset('styles.css').toString()});
    await page.evaluate(()=>{
      const rows=['News','Consent','Old'].map((title,i)=>({title,threadId:'private-'+i,isUnread:i!==2,
        units:i===1?['b']:[],action:i===1?'Respond':null,
        lastMessage:{messageId:'version-'+i,body:'<img src=x>'+ 'word'.repeat(80),createdAt:new Date().toISOString()}}));
      window.GGShell={
        mountPage:opts=>document.body.innerHTML=opts.contentHtml,boot:async()=>{},canOpen:()=>true,
        getSessionToken:()=>'',getActiveProfile:()=>({roleCode:'PARENT'}),
        getWards:()=>[{studentId:'a',fullName:'Sam'},{studentId:'b',fullName:'Alex'}],
        api:p=>p,getJson:async p=>{
          if(p.includes('/status'))return {ok:true,messageTypes:[],reminderTypes:[]};
          if(p.includes('/messages'))return {ok:true,rows:[{body:'Full news'}]};
          const filter=new URL(p,'https://school.test').searchParams.get('filter');
          return {ok:true,totalPages:1,rows:structuredClone(rows.filter(r=>filter==='pending'?r.action||r.isUnread:filter==='read'?!r.isUnread:true))};
        },
        patchJson:async(_,body)=>{
          for(const row of rows)if(body.all||body.items.some(i=>i.threadId===row.threadId&&i.messageId===row.lastMessage.messageId))row.isUnread=false;
          return {ok:true};
        }
      };
    });
    await page.addScriptTag({content:productionAsset('notifications_communication.js').toString()});
    const entries=page.locator('.alert-entry');
    await entries.first().waitFor();
    assert.equal(await entries.count(),2);
    assert.match(await entries.last().innerText(),/Alex/);
    assert.doesNotMatch(await page.locator('body').innerText(),/private-|Sam|Templates Manager|Compose Communication|Manage|SOS/);
    assert.equal(await page.locator('img').count(),0);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await entries.first().click();
    await page.getByText('Full news').waitFor();
    await page.getByText('Back to alerts').click();
    assert.equal(await entries.count(),1);
    await page.locator('#readAll').click();
    await page.locator('#readAll').waitFor({state:'hidden'});
    assert.match(await entries.innerText(),/Respond/);
    await page.locator('[data-filter=read]').click();
    assert.equal(await entries.count(),3);
    await page.locator('[data-filter=all]').click();
    assert.equal(await entries.count(),3);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(width,theme,mode,'passed');
  }
}finally{await browser.close();}
