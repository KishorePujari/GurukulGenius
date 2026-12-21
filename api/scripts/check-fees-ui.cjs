const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const width of [390,1366]) {
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(4000);
      const profile={tenantId:'school',profileId:'self',roleCode:'PARENT',name:'Sample User'};
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      let checkout,plan,admin=false;
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if (/^[a-z_.-]+\.(js|html|css)$/.test(file))
          return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if (!file.startsWith('v1/')||file.endsWith('/events')) return route.abort();
        if (file.endsWith('/checkout')) checkout=route.request().postDataJSON();
        if (file.endsWith('/plan')) plan=route.request().postDataJSON();
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,
          snapshot:{...profile,effectivePermissions:['fees.view','fees.pay'],effectiveFeatureFlags:[]},
          schools:[{id:'school',name:'School'}],campuses:[{id:'campus',name:'Campus'}],
          years:[{id:'year',name:'Year'}],wards:[{studentId:'child',fullName:'Child'}],
          summary:admin?null:{total:34500,paid:0,outstanding:34500,overdue:0,upcoming:'2026-04-01'},
          headers:['Date','Net'],entries:[['2026-01-01',100]],count:1,groups:[['2026-01-01',100]],
          access:admin?{report:true,export:true,manage:true,remind:true}:{family:true,pay:true},plans:[],mode:'test',items:[{id:'invoice',name:'Child',plan:'Term',
            enrolled:true,total:34500,balance:34500,paid:0,due:'2026-04-01'}],
          status:'Test paid',url:'https://rzp.io/i/test',rows:[]}});
      });
      await page.goto('https://localhost/fees_collections.html');
      await page.locator('#feeSummary').getByText('2026-04-01').waitFor();
      await page.click('[data-fee=pay]');
      await page.click('#feeSave');
      await page.locator('#feeCheckout').waitFor();
      assert.equal(await page.locator('#feeCheckout').getAttribute('href'),'https://rzp.io/i/test');
      assert.deepEqual(checkout,{institutionId:'school',campusId:'campus',yearId:'year',studentId:'child',
        invoice:'invoice',mode:'test',balance:34500});
      await page.click('#feeSave');
      await page.getByText(/Test completed/).waitFor();
      admin=true;
      profile.roleCode='SUPER_ADMIN';
      await page.reload();
      await page.click('[data-fee=plan]');
      await page.fill('[name=name]','Term plan');
      await page.fill('[name=due]','2026-04-01');
      await page.fill('[name=component]','Books');
      await page.fill('[name=amount]','500.01');
      await page.selectOption('[name=cycle]','Custom');
      await page.fill('[name=later]','2026-05-01');
      await page.selectOption('[name=penalty]','Daily');
      await page.fill('[name=rate]','10');
      await page.fill('[name=cap]','50');
      await page.fill('[name=remind]','3');
      await page.click('#feeSave');
      await page.getByText(/Plan saved/).waitFor();
      assert.deepEqual(plan.late,{kind:'Daily',rate:1000,grace:0,cap:5000});
      assert.deepEqual(plan.dates,['2026-05-01']);
      assert.equal(plan.remind,3);
      await page.click('[data-fee=reports]');
      await page.click('#feeSave');
      await page.locator('#feePreview td').first().waitFor();
      assert.deepEqual(errors,[]);
      console.log(width,'parent payment, summary, schedule and report passed');
      await page.close();
    }
  } finally { await browser.close(); }
})();
