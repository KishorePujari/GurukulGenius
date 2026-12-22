const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [390,1366]){
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(6000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      const profile={tenantId:'school',profileId:'self',roleCode:'SUPER_ADMIN',name:'Sample User'};
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      const cycle={id:'one',name:'Annual',framework:'Local',deadline:'2027-07-01',stage:'Draft',revision:1};
      let saved;
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if(/^[a-z_.-]+\.(js|html|css)$/.test(file))return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(!file.startsWith('v1/')||file.endsWith('/events'))return route.abort();
        if(file.endsWith('/accreditation/assess'))saved=route.request().postDataJSON();
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['accreditation.view','accreditation.manage'],effectiveFeatureFlags:[]},schools:[{id:'school',name:'School'}],
          scopes:[{id:'main',name:'Main'}],manage:!saved,link:true,cycles:[cycle],cycle,id:cycle.id,decisions:[],
          files:[{id:'doc',name:'Registration'}],stats:{total:1,assessed:0,score:null,attached:0,met:0,open:0,overdue:0},
          indicators:[{id:'a',name:'Teaching <standard>',domain:'Academic',target:90,weight:1,
            history:saved?[{...saved,attached:true,linked:true,created_at:new Date()}]:[]}]}});
      });
      await page.goto('https://localhost/accreditation.html');
      await page.getByText('Teaching <standard>').waitFor();
      assert.ok(await page.isHidden('#qaScope'));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.click('[data-op=assess]');
      await page.fill('[name=score]','70');
      await page.fill('[name=notes]','Reviewed.');
      await page.fill('[name=improvement]','Mentor staff');
      await page.fill('[name=due]','2027-06-01');
      await page.click('#qaForm summary');
      await page.click('[data-op=search]');
      await page.selectOption('[name=evidenceId]','doc');
      await page.click('#qaForm [type=submit]');
      await page.getByText(/Mentor staff/).waitFor();
      assert.equal(saved.indicator,'a');
      assert.equal(saved.evidenceId,'doc');
      assert.equal(saved.campusId,'main');
      assert.equal(saved.score,70);
      assert.ok(await page.isHidden('#qaNew'));
      assert.ok(await page.isHidden('[data-op=assess]'));
      assert.ok(await page.isHidden('[data-op=file]'));
      await page.selectOption('#qaFilter','missing');
      assert.ok(await page.isVisible('#qaNone'));
      await page.emulateMedia({media:'print'});
      assert.ok(await page.isVisible('.qa-item'));
      assert.deepEqual(errors,[]);
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
