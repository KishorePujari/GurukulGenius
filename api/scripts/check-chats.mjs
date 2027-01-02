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
  const page=await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.route('https://school.test/**',r=>r.fulfill({contentType:'text/html',body:'<div id="inboxCard"></div>'}));
  await page.goto('https://school.test/notifications_communication.html?view=messages');
  await page.evaluate(()=>{
    const cache=new Map();
    window.expireMedia=()=>{for(const entry of cache.values())if(entry.value?.file)entry.value.file.expires=0;};
    window.GGSession={};
    window.GGSync={mobile:true,nativeRecords:true,identity:()=>JSON.stringify(['api','session','school','teacher','TEACHER','campus','']),
      incremental:(_,key,field,request)=>request(),read:async k=>cache.get(k),
      vault:async k=>({save:async v=>cache.set(k,v)})};
    window.GGShell={getActiveProfile:()=>({profileId:'teacher',tenantId:'school',roleCode:'TEACHER'}),
      canUse:()=>true,api:p=>p,getSessionToken:()=>'',privateView:(_,key)=>({
        read:async()=>cache.get(key),save:async value=>cache.set(key,{value,expires:Date.now()+60000})})};
    window.requests=[];
    window.fetch=async(url,{body})=>{
      const {before}=JSON.parse(body);
      requests.push(url);
      if(url.endsWith('/file'))return Response.json({ok:true,file:{mime:'image/png',
        data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='}});
      return Response.json({ok:true,campuses:[{id:'campus',name:'School'}],prefs:{},
        rooms:[{room:'room',label:'Teacher',latest:'181',unread:0}],teacher:true,replies:true,
        messages:before&&Number(before)<=31?[{id:'1',body:'Earlier reply',sent:new Date()}]:
          Array.from({length:30},(_,i)=>({id:String((before?Number(before)-1:181)-i),body:'Message '+i,mine:true,sent:new Date(),mime:i||before?null:'image/png'}))});
    };
  });
  for(const name of ['offline-data','family'])await page.addScriptTag({content:productionAsset(name+'.js').toString()});
  await page.evaluate(()=>GGFamily(document.querySelector('#inboxCard')));
  await page.locator('.fc-room').click();
  await page.waitForFunction(()=>requests.filter(x=>x.endsWith('/history')).length===7);
  assert.equal(await page.evaluate(()=>requests.includes('/family/read')),false);
  await page.getByText('Open PNG').click();
  await page.locator('#fcHistory img').waitFor({state:'attached'});
  await page.evaluate(()=>{expireMedia();document.querySelector('#fcHistory img').remove();});
  await page.getByText('Open PNG').click();
  await page.locator('#fcHistory img').waitFor({state:'attached'});
  await page.context().setOffline(true);
  await page.evaluate(()=>{window.GGFlows={chat:async()=>{}};});
  for(let i=0;i<6;i++)await page.locator('#fcOlder').click();
  await page.getByText('Earlier reply').waitFor();
  await page.getByText('Open PNG').click();
  await page.locator('#fcHistory img').waitFor({state:'attached'});
  assert.equal(await page.evaluate(()=>requests.filter(x=>x.endsWith('/file')).length),2);
  console.log('Earlier messages and encrypted media adapter reuse passed');
}finally{await browser.close();}
