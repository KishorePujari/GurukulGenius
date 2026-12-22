const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const roleCode of ['PARENT','HOSTEL_WARDEN','SUPER_ADMIN'])for(const width of [390,1366]) {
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
        if(file.includes('/hostel/'))actions[op]=route.request().postDataJSON();
        const family=roleCode==='PARENT';
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['hostel.view'],effectiveFeatureFlags:[]},schools:[{id:'school',name:'School'}],
          campuses:[{id:'main',name:'Main'}],family,wards:[{studentId:'a',fullName:'Child',campusId:'main'}],
          access:{family,admin:roleCode==='SUPER_ADMIN',manage:!family,read:true,mark:!family,supervise:!family,request:family},
          building:'b',buildings:[{id:'b',name:'East',supervisor:'Warden'}],wardens:[],
          today:'2026-12-18',rooms:[{id:'room',name:'101',beds:2}],residents:[{id:'stay',name:'Child',number:'101',bed:1,room:'room',plan:'Standard',student:'a',started:new Date()}],
          items:[{id:'other',name:'Other student'}],marks:[],menus:[],logs:[],outings:[]}});
      });
      await page.goto('https://localhost/hostel.html');
      const click=k=>page.click('[data-op="'+k+'"]');
      const family=roleCode==='PARENT';
      if(family){
        await click('tab:Outings');await click('request');
        await page.selectOption('[name=purpose]','Home visit');
        await page.fill('[name=departure]','2027-01-01T12:00');
        await page.fill('[name=due]','2027-01-01T15:00');
      }else if(roleCode==='HOSTEL_WARDEN'){
        await click('tab:Attendance');await click('mark:stay:Present');
        assert.equal(await page.locator('[data-op=building]').count(),0);
      }else{
        await click('allocate:room');await page.fill('[name=q]','Other');await click('search');
        await page.selectOption('[name=student]','other');
        assert.equal(await page.inputValue('[name=bed]'),'2');
      }
      await page.click('#save');
      await page.waitForSelector('#enrollDialog',{state:'hidden'});
      const payload=actions[family?'request':roleCode==='HOSTEL_WARDEN'?'mark':'allocate'];
      assert.equal(payload.building,'b');
      if(family)assert.equal(payload.studentId,'a');
      assert.deepEqual(errors,[]);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.close();
    }
    console.log('Hostel UI passed');
  }finally{await browser.close();}
})();
