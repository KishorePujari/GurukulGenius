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
      const actions={};
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if (/^[a-z_.-]+\.(js|html|css)$/.test(file))
          return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if (!file.startsWith('v1/')||file.endsWith('/events')) return route.abort();
        const op=file.split('/').pop();
        if(file.includes('/store/'))actions[op]=route.request().postDataJSON();
        const item={tag:'FA-01',name:'Projector',location:'Hall',cost:10000,salvage:0,life:12,months:1,value:9167,
          depreciation:833,started:'2026-01-01',version:1,category:'AV',due:'2026-02-01'};
        const round={id:'round',label:'Annual'};
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['assets.view'],effectiveFeatureFlags:[]},schools:[{id:'school',name:'School'}],
          campuses:[{id:'main',name:'Main'}],access:{manage:true,verify:true,inventory:true,convert:true},day:'2026-02-02',
          summary:{assets:1,assigned:0,due:1,expiring:0},tag:item.tag,id:round.id,round,
          counts:{total:1,pending:actions.observe?0:1,exceptions:0},
          rows:op==='rounds'?[round]:op==='report'?[{kind:'Asset',code:item.tag,expected:1,name:item.name}]:[item]}});
      });
      await page.goto('https://localhost/fixed_assets.html');
      const click=k=>page.click('[data-act="'+k+'"]');
      const fill=(k,v)=>page.fill('#assetForm [name="'+k+'"]',v);
      const save=async()=>{await page.click('#assetSave');await page.waitForSelector('#enrollDialog',{state:'hidden'});};
      await click('new');
      for(const [k,v] of Object.entries({name:'Projector',category:'AV',location:'Hall',started:'2026-01-01',cost:'100',life:'12'}))await fill(k,v);
      await save();
      assert.equal(actions.register.cost,10000);
      await page.evaluate(()=>{window.print=()=>{};});
      await click('print:0');
      assert.equal(await page.locator('#printOrder rect').count(),35);
      await page.evaluate(()=>dispatchEvent(new Event('afterprint')));
      await click('custody:0');
      await page.selectOption('#assetForm [name=action]','assign');
      await fill('employee','EMP01');await fill('note','Issued');await save();
      assert.equal(actions.custody.employee,'EMP01');
      await click('service:0');
      await page.check('[name=completed]');await fill('frequency','3');await fill('note','Tested');await save();
      assert.equal(actions.service.completed,true);
      await click('rounds');await click('start');await fill('label','Annual');await save();
      await click('observe:0');await page.selectOption('[name=condition]','Found');await save();
      assert.equal(actions.observe.actual,1);
      await click('finish');await save();
      assert.equal(actions.finish.id,'round');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      console.log('Assets passed',width);
      await page.close();
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
