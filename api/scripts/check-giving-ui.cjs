const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [390,1366])for(const roleCode of ['STUDENT','SUPER_ADMIN']){
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(6000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      const profile={tenantId:'school',profileId:'self',roleCode,name:'Sample User'};
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      const manage=roleCode==='SUPER_ADMIN';
      const item={id:'one',title:'Access fund',deadline:'2099-05-01',kind:'Scholarship',purpose:'Tuition',goal:'100000',received:'10000',pledged:'5000',reserved:'10000'};
      let saved,published=false;
      const url='https://localhost/donate.html?school=school&code=example';
      const qr=await require('qrcode').toDataURL(url);
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if(/^[a-z_.-]+\.(js|html|css)$/.test(file))return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(!file.startsWith('v1/')||file.endsWith('/events'))return route.abort();
        if(file.endsWith('/publish'))published=route.request().postDataJSON().monthly;
        if(/giving\/(pledge|award|approve|grant)$/.test(file))saved=route.request().postDataJSON();
        const invoice={id:'bill',plan:'Standard',name:'Sample',balance:'10000',due:'2026-05-01'};
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:manage?['giving.view','giving.manage']:['giving.view','alumni.view'],effectiveFeatureFlags:[]},
          schools:[{id:'school',name:'School'}],campuses:[{id:'main',name:'Main'}],manage,collect:manage,
          years:[{id:'yr',name:'2026'}],rows:file.endsWith('/invoices')?[invoice]:[item],item,
          canCheck:manage,controls:manage?[{id:'control',pledge:'other',kind:'Refund',amount:'10000',
            method:'Bank',reason:'Duplicate receipt',state:'Requested',mine:false,created_at:'2026-01-01'}]:[],
          sharing:manage?{published,url,qr}:undefined,
          books:manage?{manage:true,approve:true}:undefined,spending:[],
          utilization:{used:'100',available:'10000',reserved:'0',categories:[],certificates:[{number:'UC-1',id:'test'}]},
          onlineMode:'live',url:file.endsWith('/checkout')?'https://rzp.io/demo':undefined,
          status:file.endsWith('/check')?'Paid':'Pending',
          receipt:file.endsWith('/receipt')?{number:'GIV-123',amount:10000}:undefined,
          pledges:[{id:'gift',amount:10000,state:'Pledged'}],updates:[],funds:manage?{pending:'0',approved:'0',available:'10000'}:undefined,awards:[]}});
      });
      await page.goto('https://localhost/giving.html');
      await page.click('[data-op=detail]');
      await page.getByText('Community outcomes').waitFor();
      await page.click('[data-op=checkout]');
      await page.locator('a[href="https://rzp.io/demo"]').waitFor();
      await page.click('#giveDialog [data-op=check]');
      await page.click('#giveDialog [data-op=receipt]');
      const download=page.waitForEvent('download');
      await page.getByText('Download PDF').click();
      assert.equal((await download).suggestedFilename(),'GIV-123.pdf');
      await page.click('[data-op=dismiss]');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(manage){
        await page.click('[data-op=grant]');
        await page.selectOption('[name=student]','one');
        await page.fill('[name=bill]','AWARD-2');
        await page.fill('[name=purpose]','Student support');
        await page.fill('[name=amount]','12.50');
        await page.click('#givingForm [type=submit]');
        await page.locator('#giveDialog').waitFor({state:'hidden'});
        assert.equal(saved.student,'one');
        assert.equal(saved.amount,1250);
        await page.click('[data-op=publish]');
        await page.selectOption('[name=monthly]','yes');
        await page.click('#givingForm [type=submit]');
        const qrDownload=page.waitForEvent('download');
        await page.getByText('Download QR').click();
        assert.equal((await qrDownload).suggestedFilename(),'campaign.png');
        await page.click('[data-op=approve]');
        await page.click('#givingForm [type=submit]');
        await page.locator('#giveDialog').waitFor({state:'hidden'});
        assert.equal(saved.control,'control');
        await page.click('[data-op=award]');
        await page.selectOption('[name=invoice]','bill');
      }else{
        assert.ok(await page.isHidden('[data-op=grant]'));
        assert.ok(await page.isHidden('[data-op=approve]'));
        assert.ok(await page.isHidden('[data-op=donors]'));
        assert.ok(await page.isHidden('[data-op=award]'));
        await page.click('[data-op=pledge]');
      }
      await page.fill('[name=amount]','25.50');
      await page.click('#givingForm [type=submit]');
      await page.locator('#giveDialog').waitFor({state:'hidden'});
      assert.equal(saved.amount,2550);
      assert.equal(saved.id,'one');
      assert.equal(saved.invoice,manage?'bill':undefined);
      assert.deepEqual(errors,[]);
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
