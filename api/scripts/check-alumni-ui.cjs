const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [390,1366])for(const roleCode of ['STUDENT','PRINCIPAL']){
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(5000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      const profile={tenantId:'school',profileId:'self',roleCode,name:'Sample User'};
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      const learner=roleCode==='STUDENT',actions={};
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if(/^[a-z_.-]+\.(js|html|css)$/.test(file))return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(!file.startsWith('v1/')||file.endsWith('/events'))return route.abort();
        if(file.includes('/alumni/'))actions[file.split('/').pop()]=route.request().postDataJSON();
        const view=actions.list?.view;
        const post={id:'p',kind:'Internship',title:'Research',organization:'Studio',deadline:'2027-01-01'};
        const rows=view==='Opportunities'?[post]:view==='Applications'?[{...post,state:'Offered',statement:'Interested'}]:
          view==='Network'?[{id:'m',state:'Review',kind:'Mentorship',question:'How?',mine:learner,name:'Mentor'}]:
          [{id:'a',name:'Alex',batch:2020,profession:'Engineer',mentor:true}];
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['alumni.view'],effectiveFeatureFlags:[]},schools:[{id:'school',name:'School'}],
          campuses:[{id:'main',name:'Main'}],learner,manage:!learner,graduate:learner,today:'2026-12-01',rows}});
      });
      await page.goto('https://localhost/alumni.html');
      const click=k=>page.click('[data-op="'+k+'"]');
      const save=async()=>{
        await page.click('#save');
        await page.waitForSelector('#enrollDialog',{state:'hidden'});
        await page.waitForSelector('#save:enabled',{state:'attached'});
      };
      if(learner){
        await click('register');
        await page.fill('[name=batch]','2020');
        await page.fill('[name=profession]','Developer');
        await save();
        assert.equal(actions.register.listed,false);
        await click('apply:p:');
        await page.fill('[name=statement]','Interested');
        await save();
        await click('advance:p:Accepted');
        await save();
        assert.equal(actions.advance.from,'Offered');
        await click('tab:Directory');
        await click('request:a:Mentorship');
        await page.fill('[name=question]','What should I study?');
        await save();
        assert.equal(actions.request.kind,'Mentorship');
      }else{
        await click('tab:Reviews');
        await click('verify:a:Approved');
        await save();
        assert.equal(actions.verify.state,'Approved');
        await click('tab:Network');
        await click('respond:m:Invited');
        await save();
        assert.equal(actions.respond.state,'Invited');
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      assert.deepEqual(errors,[]);
      await page.close();
    }
    console.log('Alumni UI passed');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
