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
      let manage=true,saved;
      const item={id:'id',kind:'Inspection',owner:'self',responsible:'Admin',due:'2027-05-31',title:'Building <check>',state:'Open',revision:1,days:5};
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if(/^[a-z_.-]+\.(js|html|css)$/.test(file))return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(!file.startsWith('v1/')||file.endsWith('/events'))return route.abort();
        if(file.endsWith('/governance/update'))saved=route.request().postDataJSON();
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['governance.view','governance.manage'],effectiveFeatureFlags:[]},schools:[{id:'school',name:'School'}],
          scopes:[{id:'main',name:'Main'}],manage,owners:[{id:'self',name:'Admin'}],stats:{open:1,soon:1,total:1,overdue:0},
          rows:[item],item,history:[]}});
      });
      await page.goto('https://localhost/governance.html');
      await page.getByText('Building <check>').waitFor();
      assert.ok(await page.isHidden('#govScope'));
      await page.selectOption('#govView','month');
      await page.locator('.gov-date').waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.click('[data-id]');
      await page.selectOption('[name=action]','Findings');
      await page.fill('[name=notes]','Corrective plan');
      await page.fill('[name=due]','2027-06-30');
      manage=false;
      await page.click('#govForm [type=submit]');
      await page.waitForSelector('#govDialog',{state:'hidden'});
      assert.equal(saved.action,'Findings');
      assert.equal(saved.campusId,'main');
      await page.click('[data-id]');
      await page.locator('#govDialog').waitFor();
      assert.ok(await page.isHidden('#govAdd'));
      assert.ok(await page.isHidden('#govForm [type=submit]'));
      assert.deepEqual(errors,[]);
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
