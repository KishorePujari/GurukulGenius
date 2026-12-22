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
      let checkout,plan,proposal,registration,consent,publication,combined,issued,advance,applied,cancel,admin=false;
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if (/^[a-z_.-]+\.(js|html|css)$/.test(file))
          return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if (!file.startsWith('v1/')||file.endsWith('/events')) return route.abort();
        if (file.endsWith('/checkout')) checkout=route.request().postDataJSON();
        if (file.endsWith('/plan')) plan=route.request().postDataJSON();
        if(file.endsWith('/propose')) proposal=route.request().postDataJSON();
        if(file.endsWith('/register')) registration=route.request().postDataJSON();
        if(file.endsWith('/advance')) advance=route.request().postDataJSON();
        if(file.endsWith('/applyCredit')) applied=route.request().postDataJSON();
        if(file.endsWith('/cancel')) cancel=route.request().postDataJSON();
        if(file.endsWith('/students')) return route.fulfill({json:{ok:true,students:[{id:'child',name:'Child',admission:'A1'}]}});
        if(file.endsWith('/credit')) return route.fulfill({json:{ok:true,rows:[],balance:9000}});
        if(file.endsWith('/receipts')) return route.fulfill({json:{ok:true,receipts:[],credit:9000,item:{id:'invoice',name:'Child',
          admission:'A1',plan:'Term',paid:5000,balance:30000,components:[],total:35000}}});
        if(file.endsWith('/consent')) consent=route.request().postDataJSON();
        if(file.endsWith('/publishSpecial')) publication=route.request().postDataJSON();
        if(file.endsWith('/familyCheckout')) combined=route.request().postDataJSON();
        if(file.endsWith('/family')) return route.fulfill({json:{ok:true,rows:['Child','Sibling','Other'].map((name,i)=>({
          name,id:'invoice'+i,student:'child'+i,mode:'test',group:i===2?2:1,plan:'Tuition',due:'2026-04-01',balance:20000
        }))}});
        if(file.endsWith('/bulkOptions')) return route.fulfill({json:{ok:true,sections:[{id:'section',name:'Grade 5'}]}});
        if(file.endsWith('/bulkPreview')) return route.fulfill({json:{ok:true,preview:{students:3,skipped:1,invoices:2,total:40000,version:'sample'}}});
        if(file.endsWith('/bulkIssue')) {
          issued=route.request().postDataJSON();
          return route.fulfill({json:{ok:true,issued:2}});
        }
        if(file.endsWith('/special')) return route.fulfill({json:{ok:true,manager:admin,canPay:!admin,
          sections:[{id:'section',name:'Grade 5'}],rows:[{id:'trip',name:'Museum visit',amount:12000,capacity:40,taken:2,
            event:'2030-03-01',mode:'test',description:'Museum tour',components:[{name:'Trips'}]}]}});
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,
          snapshot:{...profile,effectivePermissions:['fees.view','fees.pay',...(admin?['fees.accounts.manage']:[])],effectiveFeatureFlags:[]},
          global:true,vaultReady:true,accounts:[{name:'transport',mode:'test'}],categories:[{name:'Bus fee'}],rules:[],
          schools:[{id:'school',name:'School'}],campuses:[{id:'campus',name:'Campus'}],
          years:[{id:'year',name:'Year'}],wards:[{studentId:'child',fullName:'Child'}],
          summary:admin?null:{total:34500,paid:0,outstanding:34500,overdue:0,upcoming:'2026-04-01'},
          headers:['Date','Net'],entries:[['2026-01-01',100]],count:1,groups:[['2026-01-01',100]],
          access:admin?{advance:true,cancel:true,applyCredit:true,special:'manager',report:true,export:true,manage:true,remind:true}:{special:'parent',family:true,pay:true},plans:[{id:'plan',name:'Tuition',total:20000,schedule:'Once'}],items:[{mode:'test',id:'invoice',name:'Child',plan:'Term',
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
      await page.click('[data-fee=pay]');
      await page.fill('[name=partial]','150.25');
      await page.click('#feeSave');
      await page.locator('#feeCheckout').waitFor();
      assert.equal(checkout.amount,15025);
      await page.click('#feeSave');
      await page.click('[data-fee=family]');
      await page.check('[data-pick="0"]');
      await page.check('[data-pick="1"]');
      assert.ok(await page.isDisabled('[data-pick="2"]'));
      await page.fill('[data-part="1"]','125.50');
      assert.ok(await page.evaluate(()=>document.querySelector('#enrollDialog').scrollWidth<=document.querySelector('#enrollDialog').clientWidth+1));
      await page.click('#feeSave');
      await page.locator('#feeCheckout').waitFor();
      assert.deepEqual(combined.items.map(x=>x.amount),[20000,12550]);
      await page.click('#feeSave');
      await page.click('[data-fee=events]');
      await page.click('[data-fee=accept]');
      await page.click('#feeSave');
      assert.equal(consent,undefined);
      await page.check('#feeFields input[type=checkbox]');
      await page.click('#feeSave');
      await page.locator('#feeCheckout').waitFor();
      assert.equal(consent.collection,'trip');
      assert.equal(consent.studentId,'child');
      assert.equal(consent.consent,true);
      admin=true;
      profile.roleCode='SUPER_ADMIN';
      await page.reload();
      await page.click('[data-fee=credit]');
      await page.selectOption('[name=student]','child');
      await page.click('#feeSave');
      await page.click('#feeSave');
      await page.fill('[name=amount]','120.25');
      await page.fill('[name=note]','Test advance');
      await page.fill('[name=reference]','TEST-123');
      await page.check('#feeFields input[type=checkbox]');
      await page.click('#feeSave');
      await page.click('[data-fee=details]');
      assert.equal(advance.amount,12025);
      await page.getByRole('button',{name:/Apply credit/}).click();
      await page.fill('[name=note]','Test allocation');
      await page.click('#feeSave');
      await page.click('[data-fee=details]');
      assert.equal(applied.amount,9000);
      await page.getByRole('button',{name:'Cancel invoice'}).click();
      await page.fill('[name=note]','Incorrect invoice');
      await page.check('#feeFields input[type=checkbox]');
      await page.click('#feeSave');
      await page.waitForSelector('[data-fee=bulk]');
      assert.equal(cancel.paid,5000);
      await page.click('[data-fee=bulk]');
      await page.selectOption('[name=plan]','plan');
      await page.check('[name=sections]');
      await page.click('#feeSave');
      await page.getByText(/existing invoices skipped/).waitFor();
      await page.click('#feeSave');
      await page.getByText('2 invoices issued.').waitFor();
      assert.deepEqual(issued.sections,['section']);
      assert.equal(issued.version,'sample');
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
      await page.click('[data-fee=close]');
      await page.click('[data-fee=events]');
      await page.click('[data-fee=publishSpecial]');
      for(const [name,v] of Object.entries({title:'Museum visit',category:'Trips',description:'Museum tour',capacity:'40',amount:'120',event:'2030-03-01',deadline:'2030-02-10'}))
        await page.fill('#feeFields [name='+name+']',v);
      for(const box of await page.locator('#feeFields input[type=checkbox]').all()) await box.check();
      await page.click('#feeSave');
      await page.getByText(/Published to/).waitFor();
      assert.deepEqual(publication.sections,['section']);
      assert.equal(publication.amount,12000);
      await page.goto('https://localhost/payment_accounts.html');
      await page.click('#merchantAdd summary');
      for(const [name,v] of Object.entries({name:'bus-2',key:'rzp_test_123456',secret:'sample-test',webhook:'mock-webhook-secret'}))
        await page.fill('#merchantForm [name='+name+']',v);
      await page.click('#merchantForm button.primary');
      await page.getByText('Change recorded.').waitFor();
      assert.equal(registration.name,'bus-2');
      assert.equal(registration.allowLive,false);
      assert.equal(await page.inputValue('#merchantForm [name=secret]'),'');
      await page.fill('#routeCategory','Bus fee');
      await page.selectOption('#routeDestination','transport');
      await page.click('#routeForm button');
      await page.getByText('Change recorded.').waitFor();
      assert.deepEqual(proposal,{institutionId:'school',campusId:'campus',category:'Bus fee',institution:false,merchant:'transport'});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      assert.deepEqual(errors,[]);
      console.log(width,'parent payment, summary, schedule and report passed');
      await page.close();
    }
  } finally { await browser.close(); }
})();
