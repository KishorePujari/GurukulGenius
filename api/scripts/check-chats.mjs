import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {productionAsset} from '../../shared/release-web.mjs';

const browser=await chromium.launch({channel:'chrome'});
try{
  for(const width of [360,1366])for(const theme of ['light','dark'])for(const mode of ['accessible','neo']){
    const page=await browser.newPage({viewport:{width,height:820}});
    const errors=[];
    page.setDefaultTimeout(4000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://school.test/**',r=>r.fulfill({contentType:'text/html',
      body:'<body class="dashboard-page" data-theme="'+theme+'" data-ui-mode="'+mode+'" data-active-nav="notifications_communication"><div id="inboxCard"></div></body>'}));
    await page.goto('https://school.test/notifications_communication.html?view=messages');
    await page.addStyleTag({content:productionAsset('styles.css').toString()});
    await page.addScriptTag({content:productionAsset('family.js').toString()});
    await page.evaluate(async()=>{
      window.GGShell={getActiveProfile:()=>({profileId:'p',roleCode:'PARENT',tenantId:'s'}),canUse:()=>true,
        api:p=>p,privateView:()=>null,getSessionToken:()=>''};
      const direct={room:'private',group:false,label:'Student / Priya Sharma / Class 5 / A',latest:'1',unread:1,preview:'Welcome'};
      const messages=[{id:'1',sent:new Date(),body:'Welcome',teacher:true}];
      window.fetch=async(url,{body})=>{
        const action=url.split('/').pop(),b=JSON.parse(body);
        if(action==='send'){
          window.posted=b;
          messages.unshift({id:'2',body:b.text,mine:true,sent:new Date(),quote:'Welcome',delivered:1,total:1});
        }
        if(action==='configure')direct.pinned=b.pinned;
        if(action==='read')direct.unread=0;
        return Response.json({ok:true,campuses:[{id:'c',name:'Main'}],alertsEditable:true,prefs:{},
          rooms:[direct,{room:'group',group:true,label:'Class 5 / A / Priya Sharma'}],messages,replies:b.room==='private'});
      };
      await window.GGFamily(document.querySelector('#inboxCard'));
    });
    const rooms=page.locator('.fc-room');
    assert.equal(await rooms.count(),2);
    await page.getByRole('searchbox').fill('Welcome');
    assert.equal(await rooms.count(),1);
    await rooms.first().click();
    await page.getByText('Welcome',{exact:true}).last().waitFor();
    await page.getByRole('button',{name:'Reply',exact:true}).click();
    await page.locator('textarea').fill('Draft');
    await page.evaluate(()=>window.dispatchEvent(new Event('gg:inbox-changed')));
    await page.waitForTimeout(600);
    assert.equal(await page.locator('textarea').inputValue(),'Draft');
    await page.getByRole('button',{name:'Send',exact:true}).click();
    await page.getByText(/Delivered/).waitFor();
    assert(await page.evaluate(()=>{
      const incoming=document.querySelector('#fcHistory li.received');
      const outgoing=document.querySelector('#fcHistory li.mine');
      const list=incoming.parentElement.getBoundingClientRect();
      const left=incoming.getBoundingClientRect(),right=outgoing.getBoundingClientRect();
      return Math.abs(left.left-list.left)<1 && Math.abs(right.right-list.right)<1 &&
        left.left<right.left && left.right<right.right &&
        getComputedStyle(incoming).backgroundColor!==getComputedStyle(outgoing).backgroundColor;
    }),'Incoming bubbles must sit left and outgoing bubbles right with distinct fills');
    assert.equal(await page.evaluate(()=>window.posted.replyTo),'1');
    await page.locator('#fcMenu').click();
    assert(await page.locator('[data-key="muted"]').isHidden());
    assert.equal(await page.locator('#fcDirect').count(),0);
    await page.getByRole('button',{name:'Pin',exact:true}).click();
    await page.getByRole('button',{name:'Unpin',exact:true}).waitFor();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.locator('#fcBack').click();
    await page.getByRole('searchbox').fill('');
    await page.getByRole('button',{name:'Groups',exact:true}).click();
    await rooms.first().click();
    await page.getByText('Only the teacher can post.').waitFor();
    await page.locator('#fcMenu').click();
    assert(await page.locator('[data-key="muted"]').isVisible());
    assert(await page.locator('form').isHidden());
    assert.deepEqual(errors,[]);
    console.log(width,theme,mode,'passed');
    await page.close();
  }
}finally{await browser.close();}
