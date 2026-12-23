const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [390,1366]){
      const page=await browser.newPage({viewport:{width,height:820}});
      const profile={tenantId:'school',profileId:'ceo',roleCode:'COMPANY_CEO',campusId:'main'};
      const errors=[];
      let reject=false;
      page.setDefaultTimeout(5000);
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(p=>{localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p});},profile);
      await page.route('**/*',r=>{
        const file=new URL(r.request().url()).pathname.slice(1);
        if (/^(platform_health.html|platform_health.js|shell.js|config.js|styles.css)$/.test(file))
          return r.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(file.endsWith('/bootstrap'))return r.fulfill({json:{ok:true,activeProfile:profile,profiles:[profile],
          snapshot:{...profile,effectivePermissions:['dashboard.view','capability.software.manage'],effectiveFeatureFlags:[]}}});
        if(file==='v1/monitoring'){
          assert.equal(r.request().headers().authorization,'Bearer mock');
          return reject?r.fulfill({status:403,body:''}):r.fulfill({json:{ok:true,
            devices:{reporting:12,affected:4,groups:[{issue:'expiry_risk',platform:'android',
              maker:'xiaomi',os:34,build:5,affected:4,schools:2,region:'LOCAL'}]},
            regions:[{region:'LOCAL',check:{age:3,db_ms:5,backlog:10},metrics:{age:2,failed:4,p95:500,count:200,rss:132,errors:{'fees 502':4}},
              jobs:[{job:'payments',age:20,elapsed:21,healthy:false,failures:2}]}],
            incidents:[{problem:'payments job failed',region:'LOCAL',opened:new Date().toISOString(),attempts:1}] }});
        }
        return r.abort();
      });
      await page.goto('https://localhost/platform_health.html');
      await page.getByText('LOCAL / payments job failed').waitFor();
      await page.getByText(/Draft expires within 24 hours/).waitFor();
      await page.locator('#opsPanel summary').click();
      await page.locator('.jobs strong').filter({hasText:'Failed'}).waitFor();
      assert.ok(await page.locator('.jobs').isVisible());
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      reject=true;
      await page.locator('#opsRefresh').click();
      await page.locator('#opsStatus').filter({hasText:'unavailable'}).waitFor();
      assert.equal(await page.locator('#opsPanel').innerText(),'');
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(width,'monitoring layout, jobs and denial cleanup passed');
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
