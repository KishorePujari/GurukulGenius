const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const roleCode of ['PARENT','DRIVER','SUPER_ADMIN'])for(const width of [390,1366]) {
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
        if(file.includes('/transport/'))actions[op]=route.request().postDataJSON();
        const family=roleCode==='PARENT';
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['transport.view'],effectiveFeatureFlags:[]},schools:[{id:'school',name:'School'}],
          campuses:[{id:'main',name:'Main'}],family,wards:[{studentId:'a',fullName:'Child',campusId:'main'}],
          rights:{family,manage:roleCode==='SUPER_ADMIN',operate:roleCode==='DRIVER'},
          items:op==='journeys'?[{route:'Central',direction:'Pickup',mark:'Alighted',recorded:new Date()}]:
            [{id:'r',name:'Central',registration:'Bus 2',trip:'t',started:new Date(),direction:'Pickup',
              position:{lat:12,lng:77,accuracy:30},located:new Date(Date.now()-120000),aboard:0,passengers:1,
              reached:family?undefined:[],stops:[{name:'East',pickup:'08:00',drop:'16:00'}]}]}});
      });
      await page.goto('https://localhost/transport.html');
      await page.getByText(/Last known location/).waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(roleCode==='PARENT'){
        assert.equal(await page.locator('[data-bus=arrive]').count(),0);
        await page.selectOption('#busView','My journeys');
        await page.getByText(/Dropped off/).waitFor();
        assert.equal(actions.journeys.studentId,'a');
      }else{
        await page.click('[data-bus=arrive]');
        await page.click('#busCommit');
        await page.waitForSelector('#enrollDialog',{state:'hidden'});
        assert.equal(actions.arrive.stop,'East');
      }
      assert.deepEqual(errors,[]);
      await page.close();
    }
    console.log('Transport UI passed');
  }finally{await browser.close();}
})();
