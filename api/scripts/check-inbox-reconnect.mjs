import {chromium,webkit} from 'playwright-core';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {productionAsset} from '../../shared/release-web.mjs';

// Exercise the shared shell listeners without a live school, login or push provider.
const shell=readFileSync(new URL('../../web/shell.js',import.meta.url),'utf8');
function part(start,end){
  const a=shell.indexOf(start),b=shell.indexOf(end,a);
  assert(a>=0&&b>a,start);
  return shell.slice(a,b);
}
const handlers=[
  part('  function mobileBadge(','  function openPageFinder('),
  part('  let streamController,','  let handlingTap'),
  part('  let inboxRequest,','  function getNativePushToken('),
  part('    const refreshVisible =','    window.addEventListener(\'offline\',()=>'),
  part('    function reconcileInbox()', "    window.addEventListener('storage'")
].join('\n');
for(const engine of [chromium,webkit]){
  const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
  try{
    for(const width of [360,390,768,1366]){
      const page=await browser.newPage({viewport:{width,height:812}});
      page.setDefaultTimeout(3500);
      const errors=[];
      page.on('pageerror',err=>errors.push(err.message));
      await page.setContent(`<body class="dashboard-page"><button id="inboxBell"><b></b></button>
        <aside id="inboxAlert" hidden><strong></strong><a></a></aside>
        <div id="mobileBottomNav"><button title="Messages"><b data-badge="messages"></b></button>
        <button title="Alerts"><b data-badge="notifications"></b></button></div></body>`);
      await page.addStyleTag({content:productionAsset('styles.css').toString()});
      await page.evaluate(()=>{
        window.state={activeProfile:{profileId:'p',tenantId:'s',campusId:'c'},activeNavKey:'homework_parent',sessionToken:'test'};
        window.runtimeEnabled=()=>false;
        window.isItemAllowedByPermission=()=>true;
        window.registerNativePushToken=()=>{};
        window.api=path=>path;
        window.count=0;
        window.fetch=async path=>{
          if(!navigator.onLine||window.down)throw Error('unreachable');
          if(path==='/family/rooms')return Response.json({ok:true,count});
          if(path!=='/notifications/inbox/summary')throw Error(path);
          return Response.json({ok:true,unreadMessages:count,newestUnread:count?'alert'+count:null,newestChat:String(count)});
        };
      });
      await page.addScriptTag({content:handlers+'\nstartInbox();'});
      await page.waitForFunction(()=>document.querySelector('#inboxBell b').textContent==='0');
      await page.context().setOffline(true);
      await page.waitForFunction(()=>!navigator.onLine);
      await page.evaluate(()=>{window.count=1;});
      await page.context().setOffline(false);
      await page.locator('#inboxAlert').waitFor();
      const badge=page.locator('[data-badge=messages]');
      await page.waitForFunction(()=>document.querySelector('[data-badge=messages]').textContent==='1');
      assert.equal(await page.locator('#inboxAlert strong').textContent(),'New school message');
      await page.evaluate(()=>{window.down=true;window.count=2;reconcileInbox();});
      assert.equal(await badge.textContent(),'1');
      await page.evaluate(()=>{window.down=false;reconcileInbox();});
      await page.waitForFunction(()=>document.querySelector('[data-badge=messages]').textContent==='2');
      await page.evaluate(()=>{window.count=0;window.dispatchEvent(new Event('gg:foreground-message'));});
      await page.waitForFunction(()=>!document.querySelector('[data-badge=messages]').textContent&&document.querySelector('#inboxAlert').hidden);
      assert.deepEqual(errors,[]);
      console.log(engine.name(),width,'reconnect passed');
      await page.close();
    }
  }finally{await browser.close();}
}
