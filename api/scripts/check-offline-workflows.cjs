const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:360,height:740}});
    page.setDefaultTimeout(4000);
    await page.route('https://school.test/**',r=>r.fulfill({contentType:'text/html',body:'<main class="dash-main"></main>'}));
    await page.goto('https://school.test/');
    await page.evaluate(()=>{
      const p={roleCode:'TEACHER',profileId:'p',tenantId:'s',campusId:'c'};
      window.auth={activeProfile:p,session:'test'};
      localStorage.gg_auth=JSON.stringify(auth);
      window.GG_CONFIG={nativeApp:true,API_ROOT:location.origin,API_V1_ROOT:location.origin+'/v1'};
      window.GGSession={};
      window.GGShell={getActiveProfile:()=>p,getSessionToken:()=>'test',canSync:()=>true,api:x=>x};
      window.jobs=[];
      window.GGBackground=async job=>{if(job.op==='queue')jobs.push(job);return 'pending';};
      window.fetch=async(url,init)=>{
        const items=JSON.parse(init.body).items;
        return Response.json({ok:false,accepted:items.slice(1).map(i=>i.requestId),review:[items[0].requestId]},{status:409});
      };
    });
    for(const name of ['session-sync','offline-work','offline-workflows','offline-data'])
      await page.addScriptTag({path:path.resolve(__dirname,'../../web/'+name+'.js')});
    await page.evaluate(()=>{
      const save=(k,row)=>GGFlows.capture(k,'s','c',k,[{label:k,...row}]);
      save('timetable',{periods:['Science']});
      save('marks_entry',{op:'marks',id:'exam',yearId:'year',version:1,paper:0,max:20,students:[{id:'s',name:'Learner',value:12}]});
      save('planning',{op:'lesson',teachers:[{id:'t',name:'Instructor'}],start:'2026-01-01',end:'2027-01-01'});
      save('transport',{op:'ride',route:'r',trip:'t',student:'s'});
      save('hostel',{op:'roll',slot:'Morning',date:'2026-01-01',stay:'st',building:'b'});
      save('manage_library',{op:'return',id:'loan',due:'2026-01-02',canRenew:true});
      save('library_issue',{op:'issue',barcode:'123',book:'book',kind:'Student',borrower:'b'});
      save('school_store',{op:'handover',id:'allocation',version:'123',items:[{skus:['SKU'],label:'Shirt',remaining:2}]});
      save('facilities',{op:'repair'});
      save('support',{op:'ticket',departments:['Academics']});
      save('fixed_assets',{op:'observe',kind:'Stock',code:'KIT',id:'round'});
      save('accreditation',{op:'quality',id:'cycle',revision:1,indicators:[{id:'i',name:'Reading',target:80}],owners:[]});
      GGFlows.capture('governance','s','c','governance',[{op:'compliance',label:'Add requirement'}],[{id:'p',name:'Principal'}]);
      GGFlows.capture('hostel','other','c','Wrong campus',[{label:'wrong'}]);
    });
    await page.waitForFunction(async()=>!!(await GGSync.read('feed:work:governance')));
    await page.waitForFunction(async()=>!!(await GGSync.read('feed:work:school_store')));
    await page.context().setOffline(true);
    await page.evaluate(()=>{
      GGShell.mountPage=({contentHtml})=>document.querySelector('main').innerHTML=contentHtml;
      GGShell.boot=()=>new Promise(()=>{});
    });
    const mount=async k=>{
      const route=await page.evaluate(k=>{
        const path=GGFlows.routes[k];
        history.replaceState(null,'','/'+path+'.html');
        document.body.dataset.page=path;
        document.body.dataset.mode='entry';
        document.body.dataset.title=path;
        return path;
      },k);
      const file=({manage_library:'library',marks_entry:'exams'})[route]||route;
      await page.addScriptTag({path:path.resolve(__dirname,'../../web/'+file+'.js')});
      assert(await page.evaluate(route=>GGFlows.mount(document.querySelector('main'),route),route),route);
      assert.equal(await page.locator('main h2').count(),1);
      assert.equal(await page.locator('#savedClasses').count(),0);
    };
    let count=0;
    for(const k of ['marks_entry','planning','transport','hostel','manage_library','library_issue','school_store','facilities','support','fixed_assets','governance','accreditation']){
      console.log('Testing',k);
      await mount(k);
      const card=page.locator('.workflow-actions > article').filter({has:page.getByRole('heading',{name:k,exact:true})});
      await card.locator('details > summary').last().click();
      const form=card.locator('form');
      if(k==='planning'){
        await form.getByLabel('Teaching date').fill('2026-08-01');
        await form.getByLabel('Period').fill('1');
        await form.getByLabel('Topic').fill('Science');
        await form.getByLabel('Learning activity').fill('Observe');
      }
      if(k==='school_store')await form.getByLabel('Quantity').fill('1');
      if(k==='fixed_assets')await form.getByLabel('Count').fill('5');
      if(k==='support'){
        await form.getByLabel('Subject').fill('Question');
        await form.getByLabel('Department').selectOption('Academics');
        await form.getByLabel('Describe the issue').fill('Please contact me');
      }
      if(k==='accreditation'){
        await form.getByLabel('Score').fill('70');
        await form.getByLabel('Assessment notes').fill('Reading sample');
        await form.getByLabel('Corrective action').fill('Practice');
        await form.getByLabel('Due date').fill('2028-04-01');
      }
      if(k==='governance'){
        await form.getByLabel('Title').fill('Inspection');
        await form.getByLabel('Authority').fill('Board');
        await form.getByLabel('Responsible profile').selectOption('p');
        await form.getByLabel('Due date').fill('2027-02-01');
        await form.getByLabel('Notes').fill('Prepare documents');
      }
      if(k==='facilities'){
        await form.getByLabel('Problem').fill('Broken light');
        await form.getByLabel('Location').fill('Hall');
        await form.getByLabel('Details').fill('Replace bulb');
      }
      await form.getByRole('button').click();
      await page.waitForFunction(n=>jobs.length===n,++count);
      if(k==='transport'){
        await card.getByText('Record drop-off').click();
        await form.getByRole('button').click();
        await page.waitForFunction(n=>jobs.length===n,++count);
      }
    }
    const items=await page.evaluate(()=>jobs.at(-1).body.items);
    assert.deepEqual(items.map(i=>i.op),['marks','lesson','ride','ride','roll','return','issue','handover','repair','ticket','observe','compliance','assessment']);
    assert.equal(items[10].entry.actual,5);
    assert.equal(items[3].mark,'Alighted');
    assert.equal(items[7].lines[0].quantity,1);
    assert(!JSON.stringify(items).includes('Learner'));
    await page.context().setOffline(false);
    await page.waitForFunction(async()=>(await GGSync.read('workflow-pending'))?.review);
    assert.equal(await page.evaluate(async()=>(await GGSync.read('workflow-pending')).body.items.length),1);
    await page.evaluate(async()=>{
      window.fetch=async()=>{window.unexpectedRetry=true;throw Error('No auto-retry after conflict');};
      await GGFlows.retry();
    });
    assert.equal(await page.evaluate(()=>!!window.unexpectedRetry),false);
    const deadline=await page.evaluate(async()=>(await GGFlows.summary()).expires);
    await page.evaluate(async()=>{
      await GGFlows.notice({institutionId:'s',noticeId:'next',revision:'v'},'read');
      window.fetch=async(url,init)=>{
        const items=JSON.parse(init.body).items;
        window.replayed=items.map(i=>i.op);
        return Response.json({ok:true,accepted:items.map(i=>i.requestId),review:[]});
      };
      await GGFlows.retry();
    });
    assert.deepEqual(await page.evaluate(()=>replayed),['notice']);
    assert.equal(await page.evaluate(async()=>(await GGFlows.summary()).expires),deadline);
    assert.equal(await page.evaluate(async()=>(await GGFlows.summary()).conflicts),1);
    await page.evaluate(()=>GGFlows.panel(document.querySelector('h2')));
    await page.getByText(/Needs review: Marks/).click();
    await page.getByRole('button',{name:'Retry this entry'}).click();
    await page.waitForFunction(async()=>!(await GGFlows.summary()).count);
    assert.deepEqual(await page.evaluate(()=>replayed),['marks']);
    await mount('transport');
    assert.equal(await page.locator('h2').innerText(),'Transport');
    assert.equal(await page.getByText(/Kit distribution/).count(),0);
    console.log('Offline timetable, eleven write workflows and partial conflict reconciliation passed');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
