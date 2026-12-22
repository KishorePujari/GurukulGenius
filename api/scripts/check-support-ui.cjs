const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [390,1366])for(const roleCode of ['PARENT','FRONT_DESK']){
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(5000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      const profile={tenantId:'school',profileId:'self',roleCode,name:'Sample User'};
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      const parent=roleCode==='PARENT',actions={};
      const ticket={id:'one',number:12,department:'General',priority:'Urgent',state:'Open',revision:2,title:'<b>Sample</b>',due:new Date()};
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if(/^[a-z_.-]+\.(js|html|css)$/.test(file))return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(!file.startsWith('v1/')||file.endsWith('/events'))return route.abort();
        if(file.includes('/support/'))actions[file.split('/').pop()]=route.request().postDataJSON();
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['support.ticket.view'],effectiveFeatureFlags:[]},schools:[{id:'school',name:'School'}],
          campuses:[{id:'main',name:'Main'}],family:parent,wards:[{studentId:'a',fullName:'Child',campusId:'main'}],
          access:{create:true,queues:parent?[]:['General']},departments:['Finance','General'],
          stats:{total:1,active:1,escalations:0,resolved:0},tickets:[ticket],ticket,
          history:[{action:'create',message:'Hello',created_at:new Date()}],controls:parent?['escalate']:['route']}});
      });
      await page.goto('https://localhost/support.html');
      const click=k=>page.click('[data-op="'+k+'"]');
      await page.getByText('<b>Sample</b>',{exact:true}).waitFor();
      assert.equal(await page.isVisible('#campus'),false);
      assert.equal(await page.isVisible('#view'),!parent);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(parent){
        await click('create');
        await page.fill('[name=title]','Missing receipt');
        await page.selectOption('[name=department]','Finance');
        await page.fill('[name=message]','Please help');
        await page.click('#save');
        await page.waitForSelector('#enrollDialog',{state:'hidden'});
        assert.equal(actions.create.studentId,'a');
      }else await page.selectOption('#view','Queue');
      await click('detail:one');
      const op=parent?'escalate':'route';
      await click('action:'+op);
      if(!parent)await page.selectOption('[name=department]','Finance');
      await page.fill('[name=message]','Please review');
      await page.click('#save');
      await page.waitForSelector('#enrollDialog',{state:'hidden'});
      assert.equal(actions[op].revision,2);
      assert.deepEqual(errors,[]);
      await page.close();
    }
    console.log('Support UI passed');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
