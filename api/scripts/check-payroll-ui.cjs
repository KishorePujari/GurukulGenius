const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const width of [390,1366]) {
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(4000);
      const profile={tenantId:'school',profileId:'self',roleCode:'SUPER_ADMIN',name:'Sample User'};
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      let changes;
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if (/^[a-z_.-]+\.(js|html|css)$/.test(file))
          return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if (!file.startsWith('v1/')||file.endsWith('/events')) return route.abort();
        if(file.endsWith('/mark')) changes=route.request().postDataJSON().changes;
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,
          snapshot:{...profile,effectivePermissions:['staff.attendance.manage','payroll.settings.manage','payroll.process','payslip.self.view'],effectiveFeatureFlags:[]},
          schools:[{id:'school',name:'School'}],campuses:[{id:'campus',name:'Campus'}],
          rows:[{id:'1',name:'Teacher',code:'T1',version:0,paidDays:30,terms:{basic:1000},net:1000},
                {id:'2',name:'Second',code:'T2',version:1,status:'Leave'}],ready:true,status:'Preview'}});
      });
      for(const file of ['staff_attendance','salary_settings','payroll_processing','my_payslips']){
        await page.goto('https://localhost/'+file+'.html');
        await page.waitForSelector('#payList .record');
        if(file==='staff_attendance'){
          await page.click('[data-op=Present]');
          await page.click('[data-op=mark]');
          await page.getByText('Attendance saved.').waitFor();
          assert.deepEqual(changes,[{id:'1',version:0,status:'Present'}]);
        }
        if(file==='salary_settings') await page.locator('#payList summary').first().click();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),file+' overflow');
      }
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(width,'staff screens OK');
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
