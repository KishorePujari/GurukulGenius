const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [390,1366]){
      const page=await browser.newPage({viewport:{width,height:800}});
      page.setDefaultTimeout(5000);
      const profile={tenantId:'school',profileId:'admin',roleCode:'PRINCIPAL',campusId:'main'};
      const errors=[],calls=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if(/^[a-z_.-]+\.(js|html|css)$/.test(file))return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(file.endsWith('/bootstrap'))return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,
          snapshot:{...profile,effectivePermissions:['students.promote'],effectiveFeatureFlags:[]}}});
        if(!file.startsWith('v1/enrollment/'))return route.abort();
        const action=file.split('/').pop(),body=route.request().postDataJSON();
        calls.push({action,body});
        const source={id:'s',courseId:'1',course:'Class 1',label:'A',term:'2026',year:'old',start:'2026-04-01'};
        const later={...source,id:'same',term:'2027',year:'new',start:'2027-04-01'};
        return route.fulfill({json:{ok:true,schools:[{id:'school',name:'School'}],campuses:[{id:'main',name:'Main'}],
          access:{promote:true},items:[],sections:[source,later,{...later,id:'next',courseId:'2',course:'Class 2'}],
          students:[1,2,3].map(id=>({name:'Student '+id,id,admission:'A'+id,revision:'v1',roll:id})),
          review:body.decisions?.map(d=>({...d,name:'Student '+d.id,admission:'A'+d.id,destination:d.section})),batch:'batch',completed:3,
          batches:[{id:'batch',source:'Class 1',target:'2027',total:3,reason:'Annual review',date:'2027-04-01'}]}});
      });
      try{
        await page.goto('https://localhost/student_lifecycle.html');
        await page.click('[data-op=transition]');
        await page.click('#regCommit');
        await page.selectOption('[name=allKind]','Promoted');
        await page.fill('[name=first]','101');
        await page.click('#applyGroup');
        await page.selectOption('[name=k1]','Detained');
        await page.selectOption('[name=k2]','Alumni');
        await page.fill('[name=reason]','Annual review');
        await page.check('[name=cleared]');
        assert.ok(await page.evaluate(()=>document.querySelector('dialog[open]').scrollWidth<=document.querySelector('dialog[open]').clientWidth+1));
        await page.click('#regCommit');
        await page.click('#yearBack');
        assert.equal(await page.inputValue('[name=r0]'),'101');
        await page.click('#regCommit');
        await page.check('[name=approveTransition]');
        await page.click('#regCommit');
        await page.getByText(/3 students processed/).waitFor();
        const decisions=calls.find(x=>x.action==='previewYear').body.decisions;
        assert.deepEqual(decisions.map(x=>x.section),['next','same',undefined]);
        assert.equal(decisions[2].cleared,true);
        assert.equal(calls.filter(x=>x.action==='commitYear').length,1);
        await page.click('[data-op=batches]');
        await page.getByText('Annual review / batch').waitFor();
        assert.deepEqual(errors,[]);
        console.log(width,'transition, allocation, preview, confirmation and history passed');
      }catch(error){console.error(calls.map(c=>c.action),errors,await page.locator('body').innerText().then(s=>s.slice(-450)));throw error;}
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
