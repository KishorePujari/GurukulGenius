const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [390,1366]){
      const page=await browser.newPage({viewport:{width,height:820}});
      page.setDefaultTimeout(5000);
      const school={id:'pilot',name:'Pilot school',code:'TEST',state:'ONBOARDING',score:80,actions:[],version:3,
        checks:[{key:'pilot_1',done:false,required:true,label:'Acceptance'}],
        pilot:{release:'staging:'+'a'.repeat(40)+'-12-1:LOCAL',editable:true,
          health:[{healthy:false,scope:'LOCAL',detail:'Monitor stale'}],
          items:[{key:'android',label:'Android device test',reference:null}]}};
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(()=>{
        const profile={profileId:'company',tenantId:'hq',roleCode:'COMPANY_CEO'};
        localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:profile});
      });
      await page.route('**/*',r=>{
        const file=new URL(r.request().url()).pathname.slice(1);
        if (/^(readiness.html|readiness.js|onboarding.css|styles.css|shell.js|config.js|institution_redirect.js|institution_management.html|institution_management.js|onboarding.js)$/.test(file))
          return r.fulfill({path:path.resolve(__dirname,'../../web',file)});
        const ok=data=>r.fulfill({json:{ok:true,...data}});
        const profile={profileId:'company',tenantId:'hq',roleCode:'COMPANY_CEO'};
        if(file.endsWith('/bootstrap'))return ok({activeProfile:profile,profiles:[profile],
          snapshot:{...profile,effectivePermissions:['institution.manage','campus.manage','users.manage','onboarding.manage']}});
        if(file.endsWith('/institution/institutions'))return ok({canManage:true,canOnboard:true,institutions:[{institutionId:school.id,name:school.name,code:school.code}]});
        if(file.endsWith('/masters/catalog'))return ok({rows:[]});
        if(file==='v1/onboarding/schools')return r.fulfill({json:{ok:true,rows:[school]}});
        if(file==='v1/onboarding/schools/pilot/readiness'){
          assert.equal(r.request().headers().authorization,'Bearer mock');
          if(r.request().method()==='POST'){
            const data=r.request().postDataJSON();
            assert.equal(data.version,school.version++);
            assert.equal(data.release,school.pilot.release);
            assert.equal(data.item,'android');
            school.pilot.items[0].reference=data.reference;
          }
          return r.fulfill({json:{ok:true,school}});
        }
        return r.fulfill({body:''});
      });
      await page.goto('https://gateway.example/readiness.html?institutionId=pilot');
      await page.waitForSelector('#tests input');
      await page.click('#closeChecks');
      await page.locator('.inst-ready:visible').first().click();
      await page.locator('#tests input').fill('QA-123');
      await page.locator('#tests button').click();
      await page.getByText('Revoke',{exact:true}).click();
      await page.getByText('Sign off',{exact:true}).waitFor();
      assert.equal(school.version,5);
      assert.match(await page.innerText('#health'),/Monitor stale/);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('Pilot approval and revocation passed at',width);
    }
  }finally{await browser.close();}
})();
