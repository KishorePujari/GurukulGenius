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
      let reject=false,recovering=false;
      page.setDefaultTimeout(5000);
      page.on('pageerror',e=>errors.push(e.message));
      const changes=[],releases=[];
      let required=false;
      await page.addInitScript(p=>{
        localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p,
          profiles:[p,{...p,tenantId:'second',tenantName:'Second School',profileId:'second-profile'}]});
        window.GGNative={supportsOfflineJobs:()=>true};
        window.GGDevice={compatibility:async()=>({platform:innerWidth===390?'android':'ios',appId:'com.example.app',maker:innerWidth===390?'xiaomi':'apple',os:34,build:5})};
      },profile);
      await page.route('**/*',r=>{
        const file=new URL(r.request().url()).pathname.slice(1);
        if (/^(platform_health.html|platform_health.js|shell.js|config.js|styles.css)$/.test(file))
          return r.fulfill({path:path.resolve(__dirname,'../../web',file)});
        const update={required,minimum:required?6:1,latest:7,build:5,url:width===390?
          'https://play.google.com/store/apps/details?id=com.example.app':'https://apps.apple.com/app/id123456789'};
        if(file.endsWith('/bootstrap'))assert.equal(r.request().headers()['x-gg-app'],(width===390?'android':'ios')+':com.example.app:5');
        if(file.endsWith('/bootstrap')&&required)return r.fulfill({status:426,json:{ok:false,update}});
        if(file==='v1/monitoring/releases'){
          if(r.request().method()==='PUT')releases.push(r.request().postDataJSON());
          return r.fulfill({json:{ok:true,policies:releases,schools:[],history:releases}});
        }
        if(file.endsWith('/bootstrap'))return r.fulfill({json:{ok:true,update,activeProfile:profile,profiles:[profile],
          compatibility:{version:1,disabled:[
            {feature:'nativeGps',platform:'android',maker:'xiaomi',minOS:34,maxBuild:5},
            {feature:'rowSync',platform:'android',maker:'all',minBuild:6}]},
          snapshot:{...profile,effectivePermissions:['dashboard.view','capability.software.manage'],effectiveFeatureFlags:[]}}});
        if(file==='v1/monitoring/compatibility'){
          assert.equal(r.request().headers().authorization,'Bearer mock');
          if(r.request().method()==='PUT')changes.push(r.request().postDataJSON());
          return r.fulfill({json:{ok:true,version:changes.length,rules:changes.at(-1)?.rules||[],
            configured:true,schools:[{id:'school',name:'Test School'}],history:[]}});
        }
        if(file==='v1/sync-telemetry'){
          assert.equal(r.request().headers().authorization,'Bearer mock');
          return r.fulfill({json:{ok:true,queue:{events:2,waiting:3,retrying:4,final:1,truncated:false}}});
        }
        if(file==='v1/monitoring'){
          assert.equal(r.request().headers().authorization,'Bearer mock');
          return reject?r.fulfill({status:reject,body:''}):r.fulfill({json:{ok:true,
            rollout:{version:4,current:5,state:recovering?'healthy':'rolled_back',feature:'nativeGps',samples:21,failures:6,checked_at:new Date().toISOString(),
              risk:{level:'High',projection:{expected:25,upper:47},flagged:[]},
              exclusions:[{maker:'xiaomi',platform:'android',os:34,build:5,attempts:20,errors:5,
                recovery:{status:'Checking stability',percent:25,reports:14,successes:7,failures:0}}]},
            devices:{reporting:12,affected:4,groups:[{issue:'expiry_risk',platform:'android',
              maker:'xiaomi',os:34,build:5,affected:4,schools:2,region:'LOCAL'}]},
            regions:[{region:'LOCAL',check:{age:3,db_ms:5,backlog:10},metrics:{age:2,failed:4,p95:500,count:200,rss:132,errors:{'fees 502':4}},
              jobs:[{job:'payments',age:20,elapsed:21,healthy:false,failures:2}]}],
            incidents:[{problem:'payments job failed',region:'LOCAL',opened:new Date().toISOString(),attempts:1}] }});
        }
        return r.abort();
      });
      await page.goto('https://localhost/platform_health.html');
      await page.getByRole('button',{name:'Later'}).click();
      await page.locator('#changeQueue .warn').waitFor();
      assert.deepEqual(await page.locator('#changeQueue dd').allTextContents(),['2','3','4','1']);
      await page.locator('#releases summary').click();
      await page.fill('#releaseForm [name=minimum]','3');
      await page.fill('#releaseForm [name=latest]','9');
      await page.fill('#releaseForm [name=percent]','25');
      await page.fill('#releaseForm [name=reason]','Test build');
      await page.selectOption('#releaseForm [name=available]','yes');
      await page.click('#saveRelease');
      await page.getByText('Release policy saved.').waitFor();
      assert.equal(releases[0].percent,25);
      await page.getByText('LOCAL / payments job failed').waitFor();
      await page.getByText(/Draft expires within 24 hours/).waitFor();
      await page.getByText(/Automatically rolled back/).waitFor();
      await page.getByText(/6 of 21 comparable/).waitFor();
      await page.getByText(/Estimated failures per 100 similar profiles: 25/).waitFor();
      await page.getByText('Previously excluded').waitFor();
      await page.getByText('5 of 20 failed').waitFor();
      assert.equal(await page.evaluate(()=>GGShell.runtimeEnabled('nativeGps')),width!==390);
      assert.ok(await page.evaluate(()=>GGShell.runtimeEnabled('rowSync')));
      reject=503;
      await page.locator('#opsRefresh').click();
      await page.locator('#pageAccessStatus').filter({hasText:'Reconnect'}).waitFor();
      assert.ok(await page.locator('#ruleEditor').isHidden());
      reject=false;
      await page.getByRole('button',{name:'Try again',exact:true}).click();
      await page.locator('#newRule summary').click();
      await page.selectOption('#ruleEditor [name=platform]','android');
      await page.selectOption('#ruleEditor [name=maker]','xiaomi');
      await page.fill('#ruleEditor [name=percent]','10');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.locator('#ruleEditor button').click();
      await page.locator('#ruleList').filter({hasText:'10% enabled'}).waitFor();
      recovering=true;
      await page.locator('#opsRefresh').click();
      await page.getByText(/Recovery: Checking stability.*25% enabled/).waitFor();
      await page.fill('#publishRules [name=reason]','Test rollout');
      await page.selectOption('#progression','auto');
      await page.click('#publishPolicy');
      await page.getByText('Published version 1.').waitFor();
      assert.equal(changes[0].rules[0].maker,'xiaomi');
      assert.equal(changes[0].automatic,true);
      await page.locator('#publishRules summary').click();
      await page.fill('#publishRules [name=reason]','Reset test');
      await page.click('#restorePolicy');
      await page.getByText('Published version 2.').waitFor();
      assert.equal(changes[1].restore,0);
      await page.locator('#opsPanel summary').click();
      await page.locator('.jobs strong').filter({hasText:'Failed'}).waitFor();
      assert.ok(await page.locator('.jobs').isVisible());
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      reject=403;
      await page.locator('#opsRefresh').click();
      await page.locator('#opsStatus').filter({hasText:'unavailable'}).waitFor();
      assert.equal(await page.locator('#opsPanel').innerText(),'');
      assert.ok(await page.locator('#rollout').isHidden());
      assert.ok(await page.locator('#releases').isHidden());
      required=true;
      await page.reload();
      await page.getByText('Update required',{exact:true}).waitFor();
      assert.equal(await page.locator('#mobileUpdate select option').count(),2);
      assert.ok(await page.evaluate(()=>!!localStorage.gg_auth));
      assert.equal(await page.locator('#mobileUpdate button').innerText(),'Check again');
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(width,'monitoring layout, jobs and denial cleanup passed');
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
