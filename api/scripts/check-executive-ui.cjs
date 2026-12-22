const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [390,1366]){
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(5000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      const profile={tenantId:'school',profileId:'self',roleCode:'SUPER_ADMIN',name:'Sample User'};
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      const campuses=[{id:'main',name:'Main'},{id:'west',name:'West'}];
      let selected,target,schedule,simulation;
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if(/^[a-z_.-]+\.(js|html|css)$/.test(file))return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(!file.startsWith('v1/')||file.endsWith('/events'))return route.abort();
        if(file.endsWith('/executive/report'))selected=route.request().postDataJSON().campusId;
        if(file.endsWith('/executive/target'))target=route.request().postDataJSON();
        if(file.endsWith('/executive/schedule'))schedule=route.request().postDataJSON();
        if(file.endsWith('/executive/simulate')){
          simulation=route.request().postDataJSON();
          const row={year:1,capacity:100,demand:120,students:100,unplaced:20,teachers:4,support:2,
            requiredTeachers:4,requiredSupport:2,teacherHires:1,supportHires:0,
            budget:{receipts:10000,payroll:2000,costs:5000,operating:5000,investment:0,cash:5000}};
          return route.fulfill({json:{ok:true,baseline:60,paths:[[row],[{...row,students:120,unplaced:0}]]}});
        }
        const total={enrollment:{students:60,admissions:4},fees:selected?null:{invoices:5,balance:'50000',paid:'10000',overdue:'20000'}};
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['dashboard.executive.view'],effectiveFeatureFlags:[]},schools:[{id:'school',name:'School'}],
          campuses,years:[{id:'yr',name:'2026'}],yearId:'yr',at:Date.now(),total,trend:[{month:'2026-04',admissions:4}],
          canManage:true,canSchedule:true,schedule,targets:target?.goal!=null?[target]:[],
          planning:selected?[]:[{id:'main',finance:true},{id:'west',finance:false}],
          analysis:selected?null:{insights:[{campus:'main',priority:'Review',title:'Unusual admissions',reason:'Check <imports>',action:'Verify dates'}],gaps:[]},
          previous:{year:{name:'2025'},total:{enrollment:{students:45,admissions:3}}},
          forecast:{month:'2026-05',from:'2026-01',to:'2026-03',admissions:7,net:null},
          rows:campuses.filter(r=>!selected||r.id===selected).map(r=>({...r,...total}))}});
      });
      await page.goto('https://localhost/executive.html');
      const west=page.locator('table [data-campus="west"]');
      await west.waitFor();
      await page.click('#biSchedule summary');
      await page.selectOption('#biCadence','weekly');
      await page.selectOption('#biWeekday','4');
      await page.selectOption('#biAlerts','on');
      await page.click('#biPlan button');
      await page.getByText('Schedule saved.').waitFor();
      assert.equal(schedule.weekday,4);
      assert.equal(schedule.alerts,true);
      assert.equal(schedule.cadence,'weekly');
      await page.click('#biSchedule summary');
      assert.match(await page.innerText('#biReport'),/\+15 vs 2025/);
      assert.match(await page.innerText('#biReport'),/Estimate for 2026-05/);
      assert.match(await page.innerText('.bi-signal'),/Check <imports>/);
      await page.click('#biPlanner summary');
      const field=name=>page.locator('#biPlanner [name="'+name+'"]');
      await field('teachers').fill('3');
      await field('support').fill('2');
      await field('horizon').fill('1');
      await field('finance').selectOption('on');
      await page.click('.sp-copy');
      await field('BextraSeats').fill('80');
      await field('Bconstruction').fill('5000');
      for(const side of ['A','B'])for(const key of ['receipts','perStudent','teacherCost','supportCost']){
        await field(side+key).fill('100');
      }
      await page.click('.sp-form button[type=submit]');
      await page.locator('.sp-result table').waitFor();
      assert.equal(simulation.scenarios[1].budget.construction,5000);
      assert.equal(simulation.campusId,'main');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const planningCsv=page.waitForEvent('download');
      await page.click('.sp-result button');
      assert.match(require('node:fs').readFileSync(await (await planningCsv).path(),'utf8'),/Cumulative cash/);
      await field('site').selectOption('west');
      assert.equal(await field('finance').isVisible(),false);
      assert.equal(await page.locator('.sp-result table').count(),0);
      await page.click('#biPlanner summary');
      const full=page.waitForEvent('download');
      await page.click('#biCsv');
      assert.match(require('node:fs').readFileSync(await (await full).path(),'utf8'),/Unusual admissions/);
      await page.emulateMedia({media:'print'});
      assert.ok(await page.locator('#biReport').isVisible());
      assert.ok(await page.locator('#biCsv').isHidden());
      await page.emulateMedia({media:'screen'});
      assert.match(await page.innerText('#biReport'),/Follow up/);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.locator('table [data-campus="west"]').click();
      await page.waitForFunction(()=>document.querySelector('#biState').textContent.includes('West'));
      assert.equal(selected,'west');
      assert.equal(await page.locator('.bi-signal').count(),0);
      assert.doesNotMatch(await page.innerText('#biReport'),/Outstanding fees/);
      await page.fill('#biGoal','10');
      await page.click('#biEdit button[type=submit]');
      await page.getByText('Target saved.').waitFor();
      assert.equal(target.goal,10);
      assert.equal(target.campusId,'west');
      const ready=page.waitForEvent('download');
      await page.click('#biCsv');
      const csv=require('node:fs').readFileSync(await (await ready).path(),'utf8');
      assert.match(csv,/Off target/);
      assert.doesNotMatch(csv,/Overdue fees|Main|₹|Unusual admissions/);
      await page.click('#biClear');
      await page.getByText('Target cleared.').waitFor();
      await page.selectOption('#biCampus','');
      await west.waitFor();
      assert.deepEqual(errors,[]);
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
