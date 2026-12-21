const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [390,1366]){
      const page=await browser.newPage({viewport:{width,height:820}});
      const profile={tenantId:'school',profileId:'teacher',roleCode:'TEACHER',campusId:'main'};
      const writes=[],errors=[];
      page.setDefaultTimeout(4000);
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(p=>{
        if (!localStorage.gg_auth) localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p});
        Object.defineProperty(navigator,'onLine',{get:()=>!sessionStorage.offline});
      },profile);
      await page.route('**/*',r=>{
        const file=new URL(r.request().url()).pathname.slice(1);
        if (/^(sync_center.html|sync_center.js|sync_center.css|shell.js|config.js|styles.css|session-sync.js|offline-work.js)$/.test(file))
          return r.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if (file==='dashboard.html') return r.fulfill({contentType:'text/html',body:
          '<body><script src="config.js"></script><script src="shell.js"></script><script>GGShell.mountPage({activeNav:"dashboard"}); GGShell.boot().then(()=>window.ready=true)</script></body>'});
        if(file.endsWith('/bootstrap'))return r.fulfill({json:{ok:true,activeProfile:profile,profiles:[profile],
          snapshot:{...profile,effectivePermissions:['dashboard.view','attendance.manage','homework.manage'],effectiveFeatureFlags:[]}}});
        if(file.endsWith('/draft')){
          writes.push(r.request().postDataJSON());
          if(writes.length===2) return r.fulfill({status:409,json:{ok:false}});
          return r.fulfill({json:{ok:true}});
        }
        return r.abort();
      });
      await page.goto('https://localhost/sync_center.html');
      await page.waitForURL('**/dashboard.html');
      await page.waitForFunction(()=>window.ready);
      assert.equal(await page.locator('a[href="./sync_center.html"],#webPendingWork').count(),0);
      for(const file of ['session-sync','offline-work'])await page.addScriptTag({url:'./'+file+'.js'});
      const warn=()=>page.evaluate(()=>!dispatchEvent(new Event('beforeunload',{cancelable:true})));
      assert.equal(await warn(),false);
      const queue=()=>page.evaluate(async()=>{
        sessionStorage.offline='yes';
        const key=GGWork.draftKey(GGWork.draftScope('homework'));
        await GGSync.write(key,{value:{action:'save',revision:'original',fields:{title:'Private'}}},GGWork.lifetime);
      });
      const reconnect=()=>page.evaluate(()=>{delete sessionStorage.offline;dispatchEvent(new Event('online'));});
      await queue();
      assert.equal(await warn(),true);
      assert.doesNotMatch(await page.locator('#webPendingWork').innerText(),/Private|Sync Center/);
      await page.evaluate(()=>delete sessionStorage.offline);
      await page.reload();
      await page.waitForFunction(()=>window.ready && !sessionStorage.gg_pending_web);
      assert.equal(await warn(),false);
      assert.equal(writes.length,1);
      await queue();
      await reconnect();
      await page.getByText(/Review required/).waitFor();
      assert.equal(await warn(),true);
      assert.equal(await page.locator('#webPendingWork button').count(),0);
      await reconnect();
      assert.equal(writes.length,2);
      await page.evaluate(()=>GGSync.write(GGWork.draftKey(GGWork.draftScope('homework')),{},0));
      assert.equal(await warn(),false);
      assert.equal(await page.locator('#webPendingWork').count(),0);
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(width,'web redirect, retry, conflict and warning cleanup passed');
    }
  } finally {await browser.close();}
})();
