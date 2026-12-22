const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const roleCode of ['PARENT','TEACHER','SECURITY'])for(const width of [390,1366]) {
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(4000);
      const profile={tenantId:'school',profileId:'self',roleCode,name:'Sample User'};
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
        if(file.includes('/visitor/'))actions[op]=route.request().postDataJSON();
        const family=roleCode==='PARENT',gate=roleCode==='SECURITY';
        const r={id:'id',kind:'Pickup',person:'Collector',child:'Child',gate:'West',host:'Parent',purpose:'Collection',
          starts:'2026-01-01T11:00Z',expires:'2026-01-01T12:00Z',state:'Pending',version:1,actions:roleCode==='TEACHER'?['Approved']:[]};
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['visitor.view'],effectiveFeatureFlags:[]},schools:[{id:'school',name:'School'}],
          campuses:[{id:'main',name:'Main'}],family,wards:[{studentId:'a',fullName:'Child',campusId:'main'}],
          access:{family,gate,pickup:family,alert:gate},gates:[{id:'west',name:'West',earliest:'09:00'}],
          rows:[r],row:{...r,actions:['Collected']},queued:2}});
      });
      await page.goto('https://localhost/visitor.html');
      const click=k=>page.click('[data-op="'+k+'"]');
      const save=async()=>{
        await page.check('#gateForm [type=checkbox]');
        await page.click('#gateSave');await page.waitForSelector('#enrollDialog',{state:'hidden'});
      };
      if(roleCode==='PARENT'){
        await click('pickup');
        await page.fill('[name=person]','Test collector');
        await page.fill('[name=host]','Parent');
        await save();
        assert.equal(actions.request.studentId,'a');
        assert.equal(actions.request.kind,'Pickup');
      }else if(roleCode==='TEACHER'){
        await click('Approved:0');await save();assert.equal(actions.change.state,'Approved');
      }else{
        await click('scan');
        await page.fill('dialog[aria-label="Verify QR pass"] input','PASS-CODE');
        await page.getByText('Use code').click();
        await page.selectOption('#gateForm [name=gate]','west');
        await save();
        assert.equal(actions.change.state,'Collected');
        assert.equal(actions.change.code,'PASS-CODE');
        await click('alert');await page.selectOption('[name=kind]','Medical');
        await page.fill('[name=location]','West gate');await save();
        assert.equal(actions.alert.confirmed,true);
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      console.log('Campus security passed',width,roleCode);
      await page.close();
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
