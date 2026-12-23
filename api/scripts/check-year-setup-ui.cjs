const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [390,1366]){
      const page=await browser.newPage({viewport:{width,height:800}});
      page.setDefaultTimeout(5000);
      const profile={tenantId:'school',profileId:'admin',roleCode:'COMPANY_CEO',campusId:'main'};
      const errors=[],calls=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if(/^[a-z_.-]+\.(js|html|css)$/.test(file))return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(file.endsWith('/bootstrap'))return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,
          snapshot:{...profile,effectivePermissions:['academics.manage','masters.manage','fees.plan.manage'],effectiveFeatureFlags:[]}}});

        if(file.includes('/year-setup/')){
          const body=route.request().postDataJSON();
          calls.push(body);
          return route.fulfill({json:{ok:true,fees:true,campuses:[{id:'main',name:'Main'}],
            years:[{id:'old',name:'Old',start:'2026',end:'2027'},{id:'new',name:'New',start:'2028',end:'2029'}],
            id:'review',summary:{from:'Old',to:'New',staff:1,sections:1,classes:[{name:'Class 1',sections:['A'],subjects:['Math']}],
            plans:[{name:'Tuition',due:'2028-07-01'}]}}});
        }
        if(file.startsWith('v1/'))return route.fulfill({json:{ok:true,institutions:[{institutionId:'school',code:'S',name:'School'}],
          campuses:[{campusId:'main',name:'Main'}],academicYears:[],canManage:true}});
        return route.abort();
      });
      try{
        for(const name of ['academic_years_master','class_sections']){
          await page.goto('https://localhost/'+name+'.html');
          await page.click('#setupOpen');
          await page.click('#setupNext');
          await page.waitForSelector('#setupReview p');
          await page.selectOption('#setupFees','yes');
          assert.equal(await page.textContent('#setupNext'),'Preview setup');
          await page.click('#setupNext');
          await page.waitForSelector('#setupReview p');
          assert.match(await page.textContent('#setupReview'),/Tuition/);
          await page.click('#setupNext');
          await page.waitForSelector('#setupModal',{state:'hidden'});
          assert.ok(calls.at(-1).confirmed&&calls.at(-1).fees);
          assert.equal(calls.at(-1).target,'new');
          assert.deepEqual(errors,[]);
          console.log(name,width,'passed');
        }
      }catch(e){console.log(errors,page.url(),(await page.innerText('body')).slice(-380));throw e;}
      await page.close();
    }
  }finally{await browser.close();}
})();
