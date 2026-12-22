const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const roleCode of ['PARENT','HEALTH_OFFICER'])for(const width of [390,1366]) {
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
        if(file.includes('/school-health/'))actions[op]=route.request().postDataJSON();
        const family=roleCode==='PARENT';
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['health.view'],effectiveFeatureFlags:[]},schools:[{id:'school',name:'School'}],
          campuses:[{id:'main',name:'Main'}],family,wards:[{studentId:'a',fullName:'Child',campusId:'main'}],
          access:{family,update:!family,manage:!family,consent:family},intake:{},matches:[{id:'a',name:'Child',admission:'01'}],
          events:[{kind:'order',id:'ord',at:new Date(),data:{medicine:'Sample',scheduled:'2099-01-01T10:00Z'}}],
          name:'Child',admission:'01',version:'v1',queued:1}});
      });
      await page.goto('https://localhost/school_health.html');
      const click=k=>page.click('[data-op="'+k+'"]');
      const family=roleCode==='PARENT';
      if(family){
        await click('consent:ord');
        await page.check('[name=confirmed]');
      }else{
        await page.fill('#query','Child');await click('search');await click('open:a');
        await click('visit');await page.fill('[name=summary]','Summary');await page.fill('[name=privateNote]','Note');
      }
      await page.click('#save');
      await page.waitForSelector('#enrollDialog',{state:'hidden'});
      assert.equal(actions[family?'consent':'visit'].studentId,'a');
      assert.deepEqual(errors,[]);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.close();
    }
    console.log('Health UI passed');
  }finally{await browser.close();}
})();
