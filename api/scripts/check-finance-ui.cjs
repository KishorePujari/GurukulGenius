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
      let bank,close;
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if (/^[a-z_.-]+\.(js|html|css)$/.test(file))
          return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if (!file.startsWith('v1/')||file.endsWith('/events')) return route.abort();
        if(file.endsWith('/bank')) bank=route.request().postDataJSON();
        if(file.endsWith('/close')) close=route.request().postDataJSON();
        const campus={name:'Campus',gross:10000,net:10000,cash:10000,refunds:0,online:0};
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['fees.finance.view','fees.finance.manage','fees.finance.close'],effectiveFeatureFlags:[]},
          schools:[{id:'school',name:'School'}],merchants:['fees'],access:{manage:true,close:true},version:'v',
          status:'Open',open:0,items:[],campuses:[campus],totals:{...campus,charges:0,tax:0,gatewayNet:0,settlements:0,bank:0},
          deposits:[],lines:[]}});
      });
      await page.goto('https://localhost/finance_dashboard.html');
      await page.click('#finImport');
      const day=await page.inputValue('#finDay');
      await page.setInputFiles('#finFile',{name:'bank.csv',mimeType:'text/csv',buffer:Buffer.from('date,utr,amount\n'+day+',ABCD1234,100.00')});
      await page.locator('#finPreview').getByText(/1 credits/).waitFor();
      await page.click('#finSave');
      await page.click('#finClose');
      assert.deepEqual(bank.rows,[{day,utr:'ABCD1234',amount:10000}]);
      assert.equal(bank.merchant,'fees');
      await page.fill('[name=cash]','100');
      await page.check('#finForm input[type=checkbox]');
      await page.click('#finSave');
      await page.waitForSelector('#enrollDialog',{state:'hidden'});
      assert.equal(close.cash,10000);
      assert.equal(close.version,'v');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('Finance dashboard passed at',width);
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
