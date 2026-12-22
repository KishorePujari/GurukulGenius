const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const manage of [false,true])for(const width of [390,1366]) {
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(4000);
      const profile={tenantId:'school',profileId:'self',roleCode:manage?'SUPER_ADMIN':'TEACHER',name:'Sample User'};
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
        if(file.includes('/facilities/'))actions[op]=route.request().postDataJSON();
        const order={number:1,id:'work',title:'Leak',state:'Reported',version:1,priority:'Normal',location:'Office'};
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['facilities.view'],effectiveFeatureFlags:[]},schools:[{id:'school',name:'School'}],
          campuses:[{id:'main',name:'Main'}],access:{manage,expense:manage,assets:manage},day:'2026-02-02',
          contracts:[],technicians:[{id:'worker',name:'Technician'}],
          rows:actions.read?.tab==='orders'?[order,{...order,state:'Closed',id:'closed'}]:[]}});
      });
      await page.goto('https://localhost/facilities.html');
      const click=k=>page.click('[data-act="'+k+'"]');
      const fill=(k,v)=>page.fill('#facForm [name="'+k+'"]',v);
      const save=async()=>{await page.click('#facSave');await page.waitForSelector('#enrollDialog',{state:'hidden'});};
      await click('report');
      await fill('title','Leak');await fill('location','Office');await fill('details','Roof');
      await page.selectOption('[name=priority]','Urgent');
      await save();assert.equal(actions.report.priority,'Urgent');
      if(manage){
        await click('assign:0');await page.selectOption('[name=technician]','worker');await fill('due','2026-05-01');
        await save();assert.equal(actions.assign.id,'work');
        await click('expense:1');await fill('bill','B123');await fill('vendor','Supplier');await fill('amount','100.15');
        await fill('day','2026-02-01');await save();assert.equal(actions.expense.amount,10015);
        await click('plans');await click('plan');await fill('title','Water');await fill('location','Hall');
        await fill('frequency','3');await page.selectOption('[name=technician]','worker');await fill('due','2026-05-01');
        await save();assert.equal(actions.plan.frequency,3);
      }else assert.equal(await page.locator('[data-act=plans],[data-act="assign:0"]').count(),0);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      console.log('Facilities passed',width,profile.roleCode);
      await page.close();
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
