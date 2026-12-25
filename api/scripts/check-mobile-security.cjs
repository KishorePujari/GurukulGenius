const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const width of [390,1366]){
      const page=await browser.newPage({viewport:{width,height:820}});
      const profile={tenantId:'school',profileId:'admin',roleCode:'SUPER_ADMIN',campusId:'main'};
      let days=7,blocked=false;
      page.setDefaultTimeout(5000);
      page.on('pageerror',err=>console.error(err));
      page.on('dialog',dialog=>dialog.accept());
      await page.route('**/*',r=>{
        const file=new URL(r.request().url()).pathname.slice(1);
        if(['access_audit.html','access_audit.js','config.js','shell.js','styles.css'].includes(file))
          return r.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(!file.startsWith('v1/'))return r.abort();
        if(file.endsWith('/bootstrap'))return r.fulfill({json:{ok:true,activeProfile:profile,profiles:[profile],
          snapshot:{...profile,effectivePermissions:['institution.manage'],effectiveFeatureFlags:[]}}});
        if(file.endsWith('/audit/institutions'))return r.fulfill({json:{ok:true,institutions:[{id:'school',name:'School'}]}});
        if(file.endsWith('/mobile-access')){
          const {institutionId,change}=r.request().postDataJSON();
          assert.equal(institutionId,'school');
          if(change?.days)days=change.days;
          if(change?.deviceId){
            assert.equal(change.deviceId,'test-installation');
            blocked=change.blocked;
          }
          return r.fulfill({json:{ok:true,days,devices:[{id:'test-installation',platform:'Android',
            name:'Example user',verifiedAt:new Date().toISOString(),blocked}]}});
        }
        return r.fulfill({json:{ok:true,rows:[]}});
      });
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock-token',activeProfile:p}),profile);
      await page.goto('https://school.example/access_audit.html');
      await page.getByText('Mobile security & offline access',{exact:true}).click();
      await page.locator('#offlineDays').selectOption('2');
      await page.locator('#saveOfflineDays').click();
      await page.locator('#mobileStatus').getByText(/Saved/).waitFor();
      assert.equal(days,2);
      assert.equal(await page.locator('#offlineDays').inputValue(),'2');
      await page.getByText('Revoke access',{exact:true}).click();
      await page.getByText('Restore access',{exact:true}).click();
      await page.getByText('Revoke access',{exact:true}).waitFor();
      assert.equal(blocked,false);
      await page.close();
      console.log(width,'mobile security policy, revoke and restore passed');
    }
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
