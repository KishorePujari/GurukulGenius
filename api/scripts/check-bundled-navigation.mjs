import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {productionAsset} from '../../shared/release-web.mjs';

const browser=await chromium.launch({channel:'chrome'});
try{
  const page=await browser.newPage({viewport:{width:390,height:820}});
  page.setDefaultTimeout(4500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const source=['shell','session-sync','offline-work','offline-register','offline-workflows','offline-data']
    .map(name=>productionAsset(name+'.js').toString());
  await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:'<body></body>'}):r.abort());
  async function open(mode){
    await page.goto('https://school.test/dashboard.html');
    await page.evaluate(mode=>{
      const profile={tenantId:'school',campusId:mode==='other'?'south':'north',profileId:'t',roleCode:'TEACHER'};
      const auth={session:'ref',activeProfile:profile};
      localStorage.gg_auth=JSON.stringify(auth);
      window.GG_CONFIG={nativeApp:true,API_ROOT:location.origin,API_V1_ROOT:location.origin+'/v1'};
      window.GGSession={read:async()=>({...auth,token:'ref'}),update:async()=>{},renew:async()=>false};
      window.webkit={messageHandlers:{ggRecords:{postMessage:async raw=>{
        const q=JSON.parse(raw);
        if(q.resource!=='feed:navigation-v1')return {};
        if(q.op==='put')sessionStorage.nav=JSON.stringify(q);
        const row=JSON.parse(sessionStorage.nav||'{}');
        if(mode==='expired')row.expires=1;
        return row;
      }}}};
      window.fetch=async url=>{
        if(!url.endsWith('/auth/me/bootstrap'))return Response.json({ok:true,rows:[]});
        if(mode==='deny')return Response.json({ok:false,error:'Access denied'},{status:403});
        if(mode!=='online')return new Response('',{status:503});
        return Response.json({ok:true,activeProfile:profile,profiles:[profile],navigation:{pins:['attendance_take']},
          snapshot:{...profile,effectivePermissions:['dashboard.view','attendance.manage','noticeboard.view','homework.manage'],
            effectiveFeatureFlags:[{featureCode:'DIGITAL_NOTICE_BOARD',enabled:false}]}});
      };
    },mode);
    for(const content of source)await page.addScriptTag({content});
    await page.evaluate(()=>{
      GGShell.mountPage({activeNav:'dashboard',title:'Dashboard',contentHtml:'<div></div>'});
      void GGShell.boot();
    });
    if(mode==='online')await page.waitForFunction(()=>sessionStorage.nav);
    else await page.waitForFunction(()=>!document.querySelector('#pageAccessStatus').textContent.includes('Checking access'));
    return page.evaluate(()=>[...document.querySelectorAll('#mainSidebar a,#mobileBottomNav button')]
      .map(x=>x.getAttribute('href')||x.dataset.mobileRoute||x.dataset.mobileAction));
  }
  const online=await open('online');
  assert.ok(online.some(x=>x?.includes('attendance_take')));
  assert.ok(!online.some(x=>x?.includes('notice_board')));
  assert.deepEqual(await open('offline'),online);
  for(const mode of ['expired','other','deny']){
    const links=await open(mode);
    assert.ok(!links.some(x=>x?.includes('attendance_take')),mode);
  }
  assert.deepEqual(errors,[]);
  console.log('Bundled navigation parity, feature controls, expiry, campus isolation and denial passed');
}finally{await browser.close();}
