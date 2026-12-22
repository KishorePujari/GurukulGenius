const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [390,1366])for(const roleCode of ['PARENT','STUDENT','SUPER_ADMIN']){
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(6000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      const profile={tenantId:'school',profileId:'self',roleCode,name:'Sample User'};
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      const manage=roleCode==='SUPER_ADMIN';
      const item={id:'one',title:'Experience',deadline:'2099-05-01',category:'Teacher evaluation',audience:'PARENT',teacher:'Teacher',questions:['I feel safe']};
      let saved;
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if(/^[a-z_.-]+\.(js|html|css)$/.test(file))return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(!file.startsWith('v1/')||file.endsWith('/events'))return route.abort();
        if(/surveys\/(respond|create)$/.test(file))saved=route.request().postDataJSON();
        if(file.endsWith('/surveys/close'))item.closed=true;
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:manage?['surveys.view','surveys.manage']:['surveys.view'],effectiveFeatureFlags:[]},
          schools:[{id:'school',name:'School'}],campuses:[{id:'main',name:'Main'}],manage,
          teachers:[{id:'teacher',name:'Teacher'}],rows:[{...item,done:!manage&&!!saved}],
          responses:5,average:4,results:[{question:'I feel safe',mean:4,favorable:80}],recommendations:[]}});
      });
      await page.goto('https://localhost/surveys.html');
      await page.getByText('Experience',{exact:true}).waitFor();
      if(manage){
        await page.click('#svNew');
        await page.selectOption('[name=category]','Teacher evaluation');
        await page.selectOption('[name=teacher]','teacher');
        await page.fill('[name=title]','Feedback');
        await page.fill('[name=deadline]','2099-05-01');
        await page.click('#svForm [type=submit]');
        await page.getByText('Survey published.').waitFor();
        assert.equal(saved.teacher,'teacher');
        await page.click('[data-op=close]');
        await page.click('#svForm [type=submit]');
        await page.click('[data-op=report]');
        await page.getByText(/80% favorable/).waitFor();
      }else{
        assert.ok(await page.isHidden('#svNew'));
        await page.click('[data-op=respond]');
        await page.focus('[name=q0][value="4"]');
        await page.keyboard.press('Space');
        await page.fill('[name=comment]','Helpful');
        await page.click('#svForm [type=submit]');
        await page.getByText('Submitted',{exact:true}).waitFor();
        assert.deepEqual(saved.ratings,[4]);
        assert.ok(await page.isHidden('[data-op=respond]'));
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
