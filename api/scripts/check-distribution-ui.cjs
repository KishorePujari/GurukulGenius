const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const family of [false,true]) for(const width of [390,1366]) {
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(4000);
      const profile={tenantId:'school',profileId:'self',roleCode:family?'PARENT':'SUPER_ADMIN',name:'Sample User'};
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
        const items=[{category:'Uniforms',label:'Shirt',quantity:2,skus:['S','M'],given:1}];
        const name=actions.read?.studentId==='b'?'Jaya':'Ravi';
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['store.view'],effectiveFeatureFlags:[]},family,access:{family,manage:!family,distribute:!family,returns:!family,charge:true},
          schools:[{id:'school',name:'School'}],campuses:[{id:'main',name:'Main'}],years:[{id:'year',name:'Year'}],
          sections:[{id:'class',name:'Class A'}],kits:[{id:'k',name:'Uniform',section:'class',items,assigned:0,total:500,plan:'plan'}],
          wards:[{studentId:'a',fullName:'Ravi',campusId:'main'},{studentId:'b',fullName:'Jaya',campusId:'main'}],
          rows:[{name,kit:name+' uniform',items,history:[{sku:'S',quantity:1,date:'2026-03-01'}],id:'one',version:'v'}],stock:[{sku:'M',stock:3,name:'Medium',unit:'pieces'}],
          roster:[{id:'a',name:'Ravi'}],version:'preview',count:1}});
      });
      await page.goto('https://localhost/school_store.html');
      const click=k=>page.click('[data-key="'+k+'"]');
      const fill=(k,v)=>page.fill('#kitForm [name="'+k+'"]',v);
      const save=async()=>{await page.click('#kitSave');await page.waitForSelector('#enrollDialog',{state:'hidden'});};
      await page.getByText('Part collected').waitFor();
      if(family){
        assert.equal(await page.locator('[data-key=create],[data-key="give:0"]').count(),0);
        await page.selectOption('#wardSelect','b');
        await page.getByText('Jaya uniform').waitFor();
        assert.equal(actions.read.studentId,'b');
        assert.equal(await page.getByText('Ravi uniform').count(),0);
      }else{
        await click('create');
        await page.selectOption('[name=section]','class');
        await fill('name','Uniform');
        await page.selectOption('[name=category]','Uniforms');
        await fill('label','Shirt');await fill('codes','S,M');
        await save();
        assert.deepEqual(actions.create.items[0].skus,['S','M']);
        await click('allocate');
        await page.selectOption('#kitForm [name=id]','k');
        await page.click('#kitSave');
        await page.getByText('Review allocation').waitFor();
        await save();
        assert.equal(actions.allocate.version,'preview');
        await click('give:0');
        await click('scanItem');
        await page.fill('dialog[aria-label="Scan kit SKU"] input','M');
        await page.getByText('Use code').click();
        await save();
        assert.deepEqual(actions.handover.lines,[{sku:'M',quantity:1}]);
        await click('return:0');
        await page.selectOption('[name=sku]','S');
        await page.selectOption('[name=replacement]','M');
        await fill('reason','Change size');
        await save();
        assert.equal(actions.return.replacement,'M');
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('Distribution passed',width,profile.roleCode);
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
