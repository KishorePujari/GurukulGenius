const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const roleCode of ['PARENT','SUPER_ADMIN'])for(const width of [390,1366]) {
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(4000);
      const profile={tenantId:'school',profileId:'self',roleCode,name:'Sample User'};
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      const actions={};
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if (/^[a-z_.-]+\.(js|html|css)$/.test(file))
          return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if (!file.startsWith('v1/')||file.endsWith('/events')) return route.abort();
        const op=file.split('/').pop();
        if(file.includes('/enrollment/'))actions[op]=route.request().postDataJSON();
        const family=roleCode==='PARENT';
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['admissions.view'],effectiveFeatureFlags:[]},schools:[{id:'school',name:'School'}],
          campuses:[{id:'main',name:'Main'}],family,wards:[{studentId:'a',fullName:'Child',campusId:'main'}],
          access:{parent:family,manage:!family,approve:!family},sections:[{id:'s',term:'Year',course:'Class',label:'A'}],
          parent:'Parent',relation:'Father',items:[{id:'one',name:'Example',status:'Enquiry',section:'s',version:1},
            {id:'two',name:'Second',status:'Reserved',section:'s',version:4},
            {id:'three',name:'Third',status:'Applied',section:'s',version:2}]}});
      });
      await page.goto('https://localhost/admissions.html');
      const click=k=>page.locator('[data-op="'+k+'"]').first().click();
      const submit=async()=>{
        await page.click('#regCommit');
        await page.waitForSelector('#enrollDialog',{state:'hidden'});
      };
      await click('apply');
      await page.fill('[name=dob]','2018-03-01');
      await page.check('[name=declared]');
      await submit();
      assert.equal(actions.apply.declared,true);
      if(roleCode==='PARENT')assert.equal(await page.locator('[data-op=verify]').count(),0);
      else{
        await click('schedule');
        await page.fill('[name=venue]','East Hall');
        await page.fill('[name=at]','2027-02-01T12:00');
        await page.fill('[name=maximum]','50');
        await page.fill('[name=pass]','20');
        await submit();
        assert.equal(actions.schedule.maximum,50);
        await click('verify');
        for(const k of ['birth','guardian','school'])await page.selectOption('[name='+k+']','Verified');
        await page.fill('[name=mobile]','9000000000');
        await page.check('[name=confirmed]');
        await submit();
        assert.equal(actions.verify.guardian,'Verified');
      }
      assert.deepEqual(errors,[]);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.close();
    }
    console.log('Admissions UI passed');
  }finally{await browser.close();}
})();
