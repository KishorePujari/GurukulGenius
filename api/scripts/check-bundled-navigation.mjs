import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {productionAsset} from '../../shared/release-web.mjs';
import {dashboardPatch} from '../src/middleware/row-sync.ts';

const browser=await chromium.launch({channel:'chrome'});
try{
  const page=await browser.newPage({viewport:{width:390,height:820}});
  page.setDefaultTimeout(4500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const source=['shell','session-sync','offline-work','offline-register','offline-workflows','offline-data']
    .map(name=>productionAsset(name+'.js').toString());
  await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:'<body></body>'}):r.abort());
  const headers=[];
  await page.exposeFunction('landing',(header,mode)=>{
    headers.push(header);
    const layout={actions:['attendance_take'],widgets:['shortcuts']};
    const packet=dashboardPatch({available:layout,current:layout,campusId:'north',campuses:[{id:'north',name:'North'}],
      periods:[],data:{},serverTime:new Date().toISOString()},header,['school','t','','']);
    if(mode==='damaged')packet.digest='broken';
    return packet;
  });
  async function open(mode,dashboard=false){
    await page.goto('https://school.test/dashboard.html');
    await page.evaluate(mode=>{
      const profile={tenantId:'school',campusId:mode==='other'?'south':'north',profileId:'t',roleCode:'TEACHER'};
      const auth={session:'ref',activeProfile:profile};
      localStorage.gg_auth=JSON.stringify(auth);
      window.GG_CONFIG={nativeApp:true,API_ROOT:location.origin,API_V1_ROOT:location.origin+'/v1'};
      window.GGSession={read:async()=>({...auth,token:'ref'}),update:async()=>{},renew:async()=>false};
      window.webkit={messageHandlers:{ggRecords:{postMessage:async raw=>{
        const q=JSON.parse(raw);
        if(q.resource.startsWith('feed:dashboard:')){
          if(q.op==='put')sessionStorage.dashboard=JSON.stringify(q);
          if(q.op==='remove')delete sessionStorage.dashboard;
          return JSON.parse(sessionStorage.dashboard||'{}');
        }
        if(q.resource!=='feed:navigation-v1')return {};
        if(q.op==='put')sessionStorage.nav=JSON.stringify(q);
        const row=JSON.parse(sessionStorage.nav||'{}');
        if(mode==='expired')row.expires=1;
        return row;
      }}}};
      window.fetch=async (url,options)=>{
        if(url.endsWith('/dashboard/landing')){
          if(mode==='revoked')return Response.json({ok:false,error:'Access denied'},{status:403});
          if(mode==='damaged')window.beforeRollback=document.getElementById('rhError');
          return Response.json(await window.landing(options.headers['X-GG-Rows'],mode));
        }
        if(!url.endsWith('/auth/me/bootstrap'))return Response.json({ok:true,rows:[]});
        if(mode==='deny')return Response.json({ok:false,error:'Access denied'},{status:403});
        if(!window.gatewayRestored&&!['online','damaged','revoked'].includes(mode))return new Response('',{status:503});
        return Response.json({ok:true,activeProfile:profile,profiles:[profile],navigation:{pins:['attendance_take']},
          snapshot:{...profile,effectivePermissions:['dashboard.view','attendance.manage','noticeboard.view','homework.manage'],
            effectiveFeatureFlags:[{featureCode:'DIGITAL_NOTICE_BOARD',enabled:false}]}});
      };
    },mode);
    for(const content of source)await page.addScriptTag({content});
    if(dashboard){
      for(const name of ['dashboard-sync','role-dashboard','dashboard'])
        await page.addScriptTag({content:productionAsset(name+'.js').toString()});
      return;
    }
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
  await open('online',true);
  await page.waitForFunction(()=>sessionStorage.dashboard&&document.querySelector('#rhEdit'));
  await open('offline',true);
  await page.waitForSelector('#rhGreeting');
  assert.equal(await page.textContent('#rhError'),'');
  assert.equal(await page.locator('#roleHome[data-saved-view]').count(),1);
  assert.equal(await page.locator('#rhEdit').count(),0);
  assert.equal(await page.locator('#roleHome a[href*="attendance_take"]').count()>0,true);
  assert.deepEqual(headers,['d1']);
  await page.evaluate(()=>{
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('gg:access-verified'));
  });
  await page.waitForTimeout(250);
  assert.equal(await page.locator('#rhGreeting').count(),1);
  await page.evaluate(()=>{window.gatewayRestored=true;});
  await page.waitForEvent('framenavigated',{timeout:8000});
  await open('damaged',true);
  await page.waitForFunction(()=>window.beforeRollback&&!window.beforeRollback.isConnected&&
    document.querySelector('#roleHome[data-saved-view]'));
  assert.match(headers[1],/^d1(,[a-f0-9]{64}){3}$/);
  assert.equal(await page.locator('#rhEdit').count(),0);
  await open('revoked',true);
  await page.waitForSelector('#rhRetry');
  assert.equal(await page.evaluate(()=>sessionStorage.dashboard),undefined);
  assert.deepEqual(errors,[]);
  console.log('Bundled navigation, offline dashboard, rollback, expiry, campus isolation and denial passed');
}finally{await browser.close();}
