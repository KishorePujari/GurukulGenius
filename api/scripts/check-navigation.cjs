const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [390,1366]){
      const page=await browser.newPage({viewport:{width,height:820}});
      const profile={tenantId:'school',tenantName:'School',profileId:'teacher',roleCode:'TEACHER',campusName:'Main',campusId:'main'};
      const errors=[];
      let disabled=false,pins=['platform_health'],unavailable=false;
      page.setDefaultTimeout(4000);
      page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      await page.route('**/*',r=>{
        const file=new URL(r.request().url()).pathname.slice(1);
        if(['shell.js','styles.css','config.js'].includes(file))return r.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(file==='boards_master.html')return r.fulfill({contentType:'text/html',body:
          '<body><script src="config.js"></script><script src="shell.js"></script><script>GGShell.mountPage({activeNav:"boards_master"});GGShell.boot().then(()=>window.ready=true)</script>'});
        if(unavailable)return r.fulfill({status:503});
        if(file==='dashboard.html')return r.fulfill({contentType:'text/html',body:
          '<link rel="stylesheet" href="styles.css"><body><script src="config.js"></script><script src="shell.js"></script><script>GGShell.mountPage({activeNav:"dashboard"});GGShell.boot().then(()=>window.ready=true)</script>'});
        if(file.endsWith('/bootstrap'))return r.fulfill({json:{ok:true,activeProfile:profile,
          profiles:disabled?[profile,{...profile,roleCode:'DRIVER',profileId:'driver'}]:[profile],navigation:{pins},
          snapshot:{...profile,effectivePermissions:['dashboard.view','payslip.self.view','masters.view','attendance.manage'],
            effectiveFeatureFlags:disabled?[{featureCode:'PAYROLL_MANAGEMENT',isEnabled:false}]:[]}}});
        if(file.endsWith('/navigation')){
          const body=r.request().postDataJSON();assert.equal(body.profileId,profile.profileId);
          pins=body.pins;return r.fulfill({json:{ok:true}});
        }
        return r.abort();
      });
      const open=async()=>{
        await page.goto('https://localhost/dashboard.html');
        await page.waitForFunction(()=>window.ready);
        assert.equal(await page.locator('.dash-nav .nav-parent:not(:has(a))').count(),0);
        assert.equal(await page.locator('[data-nav-parent="group::Platform Settings"]').count(),0);
        if(width<760)await page.click('#mobileMenuBtn');
        else await page.hover('#mainSidebar');
      };
      await open();
      assert.equal(await page.locator('#profileSelect').isVisible(),false);
      assert.equal(await page.locator('[data-nav-parent="group::My Space"] a[href="./my_payslips.html"]').count(),1);
      assert.equal(await page.locator('[data-nav-parent="group::Pinned"]').count(),0);
      assert.deepEqual(await page.evaluate(()=>{
        const l=document.createElement('label'),s=document.createElement('select');
        l.append(s);document.body.append(l);s.add(new Option('All',''));s.add(new Option('Main','main'));
        const first=GGShell.selectContext(s),hidden=getComputedStyle(l).display==='none';
        s.add(new Option('Other','other'));s.value='other';
        return [first,hidden,GGShell.selectContext(s),getComputedStyle(l).display!=='none'];
      }),['main',true,'other',true]);
      await page.click('#findPage');
      await page.fill('#pageFinder input','payslip');
      await page.click('[aria-label="Pin My Payslips"]');
      await page.waitForSelector('[aria-label="Unpin My Payslips"]');
      assert.deepEqual(pins,['my_payslips']);
      disabled=true;
      await open();
      assert.equal(await page.locator('a[href="./my_payslips.html"]').count(),0);
      assert.deepEqual(await page.locator('#profileSelect option').allTextContents(),['Teacher','Driver']);
      disabled=false;
      profile.roleCode='PARENT';
      await open();
      const pages=await page.evaluate(()=>GGShell.dashboardLinks().map(x=>x.key));
      assert.ok(pages.includes('attendance_parent')&&pages.includes('leaves_root'));
      assert.ok(!pages.some(key=>['attendance_take','attendance_review','attendance_leaves'].includes(key)));
      pins=['boards_master'];
      profile.roleCode='SUPER_ADMIN';
      await open();
      const master='https://localhost/boards_master.html';
      await page.goto(master);
      await page.waitForSelector('#pageAccessStatus:has-text("do not have access")');
      assert.equal(await page.evaluate(()=>!!window.ready || GGShell.canOpen('boards_master')),false);
      for(const role of ['COMPANY_CEO','COMPANY_ASSOCIATE']){
        profile.roleCode=role;
        await page.goto(master);
        await page.waitForFunction(()=>window.ready);
        assert.equal(await page.locator('[data-nav-parent="group::Platform Settings"]').count(),1);
        await page.context().setOffline(true);
        await page.waitForSelector('#pageAccessStatus:has-text("Reconnect")');
        assert.equal(await page.locator('.dash-nav a[href="./boards_master.html"]').count(),0);
        assert.equal(await page.evaluate(()=>GGShell.canOpen('boards_master')),false);
        await page.context().setOffline(false);
        await page.waitForEvent('load');
        await page.waitForFunction(()=>window.ready);
      }
      unavailable=true;
      await page.goto(master);
      await page.waitForSelector('#pageAccessStatus:has-text("Reconnect")');
      assert.equal(await page.evaluate(()=>!!window.ready),false);
      assert.deepEqual(errors,[]);
      await page.close();
    }
    console.log('Navigation and context checks passed');
  }finally{await browser.close();}
})()
